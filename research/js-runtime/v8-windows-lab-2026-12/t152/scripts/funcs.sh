#!/usr/bin/env bash
# funcs.sh (T-152): static look at the hottest V8 C++ functions of the __proto__ and Object.prototype[0] profiles in
# both node binaries: size in bytes (nm -S), number of instructions, and how many instructions read the thread-local
# cage base (%fs:, MainCage::base_ is a TLS symbol in E9n) or the pointer-compression helpers. Static only, no timing.
# Run in ~/t152: bash funcs.sh   (needs nm-c.txt and nm-n.txt from `nm -C -n -S --defined-only <node>`)
C=~/node-lab/node-v24.22.3-linux-x64/bin/node
N=~/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node
funcs=(
  'v8::internal::Map::EquivalentToForTransition('
  'v8::internal::MapUpdater::FindTargetMap()'
  'v8::internal::MapUpdater::FindRootMap()'
  'v8::internal::JSObject::SetPrototype('
  'v8::internal::PrototypeIterator::Advance()'
  'v8::internal::TransitionsAccessor::GetPrototypeTransition('
  'v8::internal::JSObject::MigrateToMap('
  'v8::internal::JSObject::AddDataElement('
  'v8::internal::LookupIterator::State v8::internal::LookupIterator::LookupInRegularHolder<true>('
  'void v8::internal::LookupIterator::Start<true>()'
  'v8::internal::Object::AddDataProperty('
  'v8::internal::Runtime_GetProperty('
)
printf '%-70s | %-28s | %-28s\n' function 'E9c bytes/instr/fs-reads' 'E9n bytes/instr/fs-reads'
for f in "${funcs[@]}"; do
  row="$(printf '%-70s' "${f:0:70}")"
  for b in c n; do
    bin=$C; [ $b = n ] && bin=$N
    line=$(grep -F " $f" nm-$b.txt | grep -E '^[0-9a-f]+ [0-9a-f]+ [tTwW] ' | head -1)
    if [ -z "$line" ]; then row="$row | $(printf '%-28s' 'not a symbol (inlined)')"; continue; fi
    a=$((16#$(echo "$line" | cut -d' ' -f1))); s=$((16#$(echo "$line" | cut -d' ' -f2)))
    dis=$(objdump -d --no-show-raw-insn --start-address=$a --stop-address=$((a + s)) "$bin" | grep -E '^ +[0-9a-f]+:')
    n=$(echo "$dis" | wc -l); fs=$(echo "$dis" | grep -c '%fs:')
    row="$row | $(printf '%-28s' "$s / $n / $fs")"
    echo "$dis" > "dis-$b-$(echo "$f" | tr -c 'A-Za-z0-9' '_' | cut -c1-60).txt"
  done
  echo "$row"
done
