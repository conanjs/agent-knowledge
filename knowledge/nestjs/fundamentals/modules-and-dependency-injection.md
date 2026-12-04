---
schema: knowledge-doc/v1
type: concept
topic: nestjs/fundamentals
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output, target ES2023", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, modules, dependency-injection, providers, tokens, forwardRef, circular-dependency, encapsulation]
ranked-sources: true
---

# NestJS modules and dependency injection

## Summary
**TL;DR:** A NestJS module is a box of providers that are private unless the module exports them; a module that imports it can inject only what it exports, and every importer gets the same instance ✅[^docs-modules][^lab]. The container builds each provider once (by default) by reading the constructor's parameter types from TypeScript's emitted metadata, or an explicit token ✅[^docs-providers]. Two common startup errors are a missing export or import (`UnknownDependenciesException`) and a dependency cycle (`CircularDependencyException`) ✅[^docs-errors][^lab].
**Use this when:** you design module boundaries, read a "Nest can't resolve dependencies" error, register two providers under one token, or meet a dependency cycle.
**Not this doc:** lifetimes other than the default singleton → `nestjs/fundamentals/injection-scopes.md`; hooks that run after the graph is built → `nestjs/fundamentals/lifecycle-events.md`; dependency injection as a design idea → `software-design/oop/dependency-injection.md`.

## Problem
Without module boundaries every class can reach every other class, so a change anywhere can break anything. NestJS enforces boundaries at startup, which turns wiring mistakes into startup errors, but the errors and the rules behind them surprise newcomers:
- A service works in one module and fails with a long error message in another.
- Two modules seem to "own" a service, and it is unclear whether they share its state.
- Two providers registered under one token silently resolve to one of them.
- Two classes that need each other fail before the application starts, sometimes before Nest prints anything.

## Mental model
**Analogy:** each module is a department with its own staff (providers). Staff work only inside their department unless the department lends them out (exports). A department that wants a lent-out employee must sign an agreement with the lending department (imports). There is one employee, not a copy per borrower, so everyone who borrows them sees the same desk. The building's front desk (the container) assigns the staff, reading each job description (constructor parameter types) to know whom to send.

**Artifact:**
```ts
@Module({ providers: [PriceCalculator], exports: [PriceCalculator] })  // lends PriceCalculator out
class PricingModule {}

@Injectable()
class CheckoutService {
  constructor(private readonly calc: PriceCalculator) {}               // the type is the token
}

@Module({ imports: [PricingModule], providers: [CheckoutService] })    // borrows it
class CheckoutModule {}
```

## How it works
Four actors build the graph at startup:
- **Your classes** — their job: declare what they need, via constructor parameter types or `@Inject(token)`.
- **The TypeScript compiler** — its job: record those parameter types, via `design:paramtypes` metadata when `emitDecoratorMetadata` is on.
- **The scanner** — its job: walk the module tree from the root module, via each `@Module()`'s `imports`, `providers`, `controllers` and `exports`.
- **The injector** — its job: create each provider after its dependencies, via the tokens it finds in the current module and in the exports of imported modules.

1. **The type is the token.** The constructor parameter's type annotation is what Nest resolves: TypeScript emits the parameter types as metadata and the container reads it ✅[^docs-providers]. For anything that is not a class (a string, a symbol, an interface's implementation), you register a custom provider under a token and inject it with `@Inject(token)` ✅[^docs-custom].
2. **Encapsulation.** A module can inject only its own providers and the providers that an imported module exports; the exports form the module's public interface ✅[^docs-modules]. A module can also re-export a module it imports ✅[^docs-modules].
3. **One instance per provider.** Modules are singletons by default, so every module that imports `PricingModule` gets the same `PriceCalculator` ✅[^docs-modules]. In the lab, `CartService` and `QuoteService` in two different modules held the same object: `same PriceCalculator in CartService and QuoteService: true` ✅[^lab].
4. **Global modules.** `@Global()` makes a module's exports injectable everywhere without importing it; register a global module once, typically in the root or core module ✅[^docs-modules].
5. **Cycles.** When two providers need each other, Nest cannot construct either first. `forwardRef(() => Other)` on both sides lets Nest create one of them with a reference that is filled in later; the order in which the two constructors run is indeterminate ✅[^docs-circular]. Module cycles use `forwardRef()` on both `imports` sides ✅[^docs-circular]. A barrel file (`index.ts` that re-exports many files) can also create a cycle, and the docs advise against barrel files for module and provider classes ✅[^docs-circular].

## Worked example
One probe built six small applications with `NestFactory.createApplicationContext(Module, { abortOnError: false })` and printed what happened ✅[^lab]:

| # | Setup | Observed |
|---|---|---|
| 1 | `CheckoutModule` imports `PricingModule`, which declares `PriceCalculator` but does not export it | `UnknownDependenciesException: Nest can't resolve dependencies of the CheckoutService (?). Please make sure that the argument PriceCalculator at index [0] is available in the CheckoutModule module.` followed by three "Potential solutions" and a link to the Common errors page |
| 2 | `PricingModule` exports it; `CartModule` and `QuoteModule` both import `PricingModule` | Created; one shared `PriceCalculator` (`true`) |
| 3 | One module registers `{ provide: 'TAX_RATE', useValue: 0.1 }` and then `{ provide: 'TAX_RATE', useValue: 0.2 }` | Created with no warning; `TAX_RATE resolves to 0.2` (the later registration) |
| 4 | `AService` injects token `B_SERVICE`; `B_SERVICE` is a factory that injects `AService` | `CircularDependencyException: A circular dependency has been detected inside "AService". Please, make sure that each side of a bidirectional relationships are decorated with "forwardRef()". Note that circular relationships between custom providers (e.g., factories) are not supported since functions cannot be called more than once.` |
| 5 | `CService` and `DService` inject each other with `@Inject(forwardRef(() => …))` on both sides | Created; `CService.d.c` is the same `CService` (`true`) |
| 6 | `AService(b: BService)` and `BService(a: AService)` declared in one file, no `forwardRef` | The file failed to load before Nest ran: `ReferenceError: Cannot access 'BService' before initialization` at the emitted `__metadata("design:paramtypes", [BService])` line |

The `?` in row 1's message marks the parameter position Nest could not fill, and `index [0]` is that position.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Duplicate token in one module | The later registration wins silently ✅[^lab] | The module keeps providers in a map keyed by token, so a second entry replaces the first ✅[^src-module] |
| A subclass redeclares its constructor and relies on the parent's `@Optional()` | Since v12 the marker is read from the class that declares the constructor, so Nest throws `UnknownDependenciesException` where v11 injected `undefined`; a subclass without its own constructor keeps the parent's markers again from 12.1 ✅[^migration] | Repeat `@Optional()` in the subclass constructor ✅[^migration] |
| Cycle through a factory provider | `CircularDependencyException` ✅[^lab]. Adding `forwardRef()` on both sides removes the error but not the cycle: the class then receives an empty placeholder object instead of the factory's result ✅[^rerun] | A factory function cannot be called more than once ✅[^lab] |
| Cycle where one side is `Scope.REQUEST` | May leave a dependency `undefined` ✅[^docs-circular] | Documented limitation ✅[^docs-circular] |
| Two classes in one file reference each other as parameter types | `ReferenceError` while the file loads ✅[^lab] | Class declarations are not usable before they run; the emitted metadata reads the second class too early ✅[^lab] |
| A global module registered twice | Avoid it: the docs say to register global modules only once ✅[^docs-modules] | — |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Small feature modules with explicit exports | Boundaries checked at startup; a module's API is its `exports` list ✅[^docs-modules] | More `imports` lines |
| `@Global()` modules | No imports needed ✅[^docs-modules] | Hidden dependencies; the docs keep global modules for things like helpers or database connections ✅[^docs-modules] |
| `forwardRef()` for a cycle | Starts without restructuring ✅[^docs-circular] | Construction order indeterminate ✅[^docs-circular]; the cycle usually means two classes share a third concern that could be its own provider |

## Takeaways
- Read `UnknownDependenciesException` first as "missing export or import" and check the module named in the message; if that module is right, look for an `import type` or interface parameter, a circular file import, or a v12 subclass constructor without `@Optional()` ✅[^docs-errors][^migration].
- Never register two providers under one token in one module; the later one wins with no warning. [rule-candidate]
- Break provider cycles by extracting the shared part into a third provider; use `forwardRef()` only when that is not possible.
- Do not use barrel files to import module and provider classes inside the same folder. [rule-candidate]

## Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probe `probe-di`. [^lab]
- `nestjs/lab-setup.md` — re-run on 2026-12-02 of `probe-di`, NestJS 12.6.3 in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H. All six Worked example rows matched. A new case 4b, row 4 with `@Inject(forwardRef(() => 'B2_SERVICE'))` in the class and `inject: [forwardRef(() => A2Service)]` in the factory, started without error: `A2Service.b keys=[] typeof object; B2_SERVICE keys=["a"]; A2Service.b === B2_SERVICE: false`. The Mental model artifact, pasted as one file in its earlier order, failed `tsc` with `TS2449: Class 'CheckoutService' used before its declaration`; the current order compiles. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Modules](https://docs.nestjs.com/modules) — NestJS, living. Rank 1. Backs: encapsulation, exports as the public interface, re-export, singleton modules and shared instances, `@Global()` and registering it once. [^docs-modules]
- [Providers](https://docs.nestjs.com/providers) — NestJS, living. Rank 1. Backs: the parameter type annotation is what Nest resolves, from emitted metadata. [^docs-providers]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living. Rank 1. Backs: non-class tokens and `@Inject(token)`. [^docs-custom]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living. Rank 1. Backs: `forwardRef()` on both sides, indeterminate order, module cycles, barrel files, request-scoped cycles. [^docs-circular]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: the v12 `@Optional()` change and its 12.1 adjustment. [^migration]
- [Common errors](https://docs.nestjs.com/faq/common-errors) — NestJS, living. Rank 1. Backs: "cannot resolve dependency" and circular dependency as common errors; the missing provider or import as the most common cause; circular file imports, type or interface parameters and `import type` as other causes. [^docs-errors]
- [module.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/injector/module.ts) — NestJS, 2026. Rank 1. Backs: providers stored in a `Map` keyed by token. [^src-module]

## Related
- `nestjs/fundamentals/injection-scopes.md` — request and transient lifetimes.
- `nestjs/fundamentals/lifecycle-events.md` — the hooks run once the graph is built.
- `software-design/oop/dependency-injection.md` — the design idea behind the container.
- `js-runtime/barrel-files.md` — what barrel files cost in general.
