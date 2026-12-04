	.def	@feat.00;
	.scl	3;
	.type	0;
	.endef
	.globl	@feat.00
@feat.00 = 0
	.att_syntax
	.file	"c07_table_runtime.8d3f7c8fd4bc1808-cgu.0"
	.def	_RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_;
	.scl	3;
	.type	32;
	.endef
	.section	.text$unlikely,"xr",one_only,_RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_,unique,0
_RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_:
.seh_proc _RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_
	subq	$72, %rsp
	.seh_stackalloc 72
	.seh_endprologue
	movl	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+1024(%rip), %eax
	testl	%eax, %eax
	jne	.LBB0_1
.LBB0_2:
	.seh_startepilogue
	addq	$72, %rsp
	.seh_endepilogue
	retq
.LBB0_1:
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE(%rip), %rax
	leaq	56(%rsp), %rcx
	movq	%rax, (%rcx)
	leaq	47(%rsp), %rax
	movq	%rax, 8(%rcx)
	leaq	48(%rsp), %r8
	movq	%rcx, (%r8)
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.2(%rip), %rax
	movq	%rax, 32(%rsp)
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+1024(%rip), %rcx
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.0(%rip), %r9
	movb	$1, %dl
	callq	_RNvMs0_NtNtNtNtCse32JJ5O6R1_3std3sys4sync4once5futexNtB5_4Once4call
	jmp	.LBB0_2
	.seh_endproc

	.def	_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECsc7RiUQMwbKS_17c07_table_runtime;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECsc7RiUQMwbKS_17c07_table_runtime,unique,1
	.globl	_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECsc7RiUQMwbKS_17c07_table_runtime
	.p2align	4
_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECsc7RiUQMwbKS_17c07_table_runtime:
.seh_proc _RINvNtCse32JJ5O6R1_3std2rt10lang_startuECsc7RiUQMwbKS_17c07_table_runtime
	subq	$56, %rsp
	.seh_stackalloc 56
	.seh_endprologue
	movq	%r8, %rax
	movq	%rdx, %r8
	movq	%rcx, 48(%rsp)
	movb	%r9b, 32(%rsp)
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.3(%rip), %rdx
	leaq	48(%rsp), %rcx
	movq	%rax, %r9
	callq	_RNvNtCse32JJ5O6R1_3std2rt19lang_start_internal
	nop
	.seh_startepilogue
	addq	$56, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime,unique,2
	.p2align	4
_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime:
.seh_proc _RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	callq	*%rcx
	nop
	#APP
	#NO_APP
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtB8_4Once15call_once_forceNCINvMNtBa_9once_lockINtB1a_8OnceLockAmj100_E10initializeNCINvB19_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0B2n_;
	.scl	3;
	.type	32;
	.endef
	.globl	__xmm@00000003000000020000000100000000
	.section	.rdata,"dr",discard,__xmm@00000003000000020000000100000000
	.p2align	4, 0x0
__xmm@00000003000000020000000100000000:
	.long	0
	.long	1
	.long	2
	.long	3
	.globl	__xmm@00000004000000040000000400000004
	.section	.rdata,"dr",discard,__xmm@00000004000000040000000400000004
	.p2align	4, 0x0
__xmm@00000004000000040000000400000004:
	.long	4
	.long	4
	.long	4
	.long	4
	.globl	__xmm@00000008000000080000000800000008
	.section	.rdata,"dr",discard,__xmm@00000008000000080000000800000008
	.p2align	4, 0x0
__xmm@00000008000000080000000800000008:
	.long	8
	.long	8
	.long	8
	.long	8
	.globl	__xmm@0000000c0000000c0000000c0000000c
	.section	.rdata,"dr",discard,__xmm@0000000c0000000c0000000c0000000c
	.p2align	4, 0x0
__xmm@0000000c0000000c0000000c0000000c:
	.long	12
	.long	12
	.long	12
	.long	12
	.globl	__xmm@00000010000000100000001000000010
	.section	.rdata,"dr",discard,__xmm@00000010000000100000001000000010
	.p2align	4, 0x0
__xmm@00000010000000100000001000000010:
	.long	16
	.long	16
	.long	16
	.long	16
	.section	.text,"xr",one_only,_RNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtB8_4Once15call_once_forceNCINvMNtBa_9once_lockINtB1a_8OnceLockAmj100_E10initializeNCINvB19_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0B2n_,unique,3
	.p2align	4
_RNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtB8_4Once15call_once_forceNCINvMNtBa_9once_lockINtB1a_8OnceLockAmj100_E10initializeNCINvB19_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0B2n_:
.seh_proc _RNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtB8_4Once15call_once_forceNCINvMNtBa_9once_lockINtB1a_8OnceLockAmj100_E10initializeNCINvB19_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0B2n_
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$1072, %rsp
	.seh_stackalloc 1072
	movdqa	%xmm6, 1056(%rsp)
	.seh_savexmm %xmm6, 1056
	.seh_endprologue
	movq	(%rcx), %rax
	movq	(%rax), %rsi
	movq	$0, (%rax)
	testq	%rsi, %rsi
	je	.LBB3_4
	leaq	32(%rsp), %rcx
	movl	$1024, %r8d
	xorl	%edx, %edx
	callq	memset
	movdqa	__xmm@00000003000000020000000100000000(%rip), %xmm0
	movl	$12, %eax
	movdqa	__xmm@00000004000000040000000400000004(%rip), %xmm1
	leaq	.crctable(%rip), %rcx
	movdqa	__xmm@00000008000000080000000800000008(%rip), %xmm2
	movdqa	__xmm@0000000c0000000c0000000c0000000c(%rip), %xmm3
	movdqa	__xmm@00000010000000100000001000000010(%rip), %xmm4
	.p2align	4
.LBB3_2:
	movdqa	%xmm0, %xmm5
	paddd	%xmm1, %xmm5
	movdqa	%xmm0, %xmm6
	psrld	$8, %xmm6
	pxor	-48(%rcx,%rax,4), %xmm6
	psrld	$8, %xmm5
	pxor	-32(%rcx,%rax,4), %xmm5
	movdqu	%xmm6, -16(%rsp,%rax,4)
	movdqu	%xmm5, (%rsp,%rax,4)
	movdqa	%xmm0, %xmm5
	paddd	%xmm2, %xmm5
	movdqa	%xmm0, %xmm6
	paddd	%xmm3, %xmm6
	psrld	$8, %xmm5
	pxor	-16(%rcx,%rax,4), %xmm5
	psrld	$8, %xmm6
	pxor	(%rcx,%rax,4), %xmm6
	movdqu	%xmm5, 16(%rsp,%rax,4)
	movdqu	%xmm6, 32(%rsp,%rax,4)
	paddd	%xmm4, %xmm0
	addq	$16, %rax
	cmpq	$268, %rax
	jne	.LBB3_2
	leaq	32(%rsp), %rdx
	movl	$1024, %r8d
	movq	%rsi, %rcx
	callq	memcpy
	movaps	1056(%rsp), %xmm6
	.seh_startepilogue
	addq	$1072, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
.LBB3_4:
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.4(%rip), %rcx
	callq	_RNvNtCs5tl1yFn7Ubu_4core6option13unwrap_failed
	ud2
	.seh_endproc

	.def	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime,unique,4
	.p2align	4
_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime:
.seh_proc _RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movq	(%rcx), %rcx
	callq	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNSNvYNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtBd_4Once15call_once_forceNCINvMNtBf_9once_lockINtB1f_8OnceLockAmj100_E10initializeNCINvB1e_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceTRNtBd_9OnceStateEE9call_once6vtableB2s_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNSNvYNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtBd_4Once15call_once_forceNCINvMNtBf_9once_lockINtB1f_8OnceLockAmj100_E10initializeNCINvB1e_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceTRNtBd_9OnceStateEE9call_once6vtableB2s_,unique,5
	.p2align	4
_RNSNvYNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtBd_4Once15call_once_forceNCINvMNtBf_9once_lockINtB1f_8OnceLockAmj100_E10initializeNCINvB1e_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceTRNtBd_9OnceStateEE9call_once6vtableB2s_:
.seh_proc _RNSNvYNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtBd_4Once15call_once_forceNCINvMNtBf_9once_lockINtB1f_8OnceLockAmj100_E10initializeNCINvB1e_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceTRNtBd_9OnceStateEE9call_once6vtableB2s_
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$1072, %rsp
	.seh_stackalloc 1072
	movdqa	%xmm6, 1056(%rsp)
	.seh_savexmm %xmm6, 1056
	.seh_endprologue
	movq	(%rcx), %rax
	movq	(%rax), %rsi
	movq	$0, (%rax)
	testq	%rsi, %rsi
	je	.LBB5_4
	leaq	32(%rsp), %rcx
	movl	$1024, %r8d
	xorl	%edx, %edx
	callq	memset
	movdqa	__xmm@00000003000000020000000100000000(%rip), %xmm0
	movl	$12, %eax
	movdqa	__xmm@00000004000000040000000400000004(%rip), %xmm1
	leaq	.crctable(%rip), %rcx
	movdqa	__xmm@00000008000000080000000800000008(%rip), %xmm2
	movdqa	__xmm@0000000c0000000c0000000c0000000c(%rip), %xmm3
	movdqa	__xmm@00000010000000100000001000000010(%rip), %xmm4
	.p2align	4
.LBB5_2:
	movdqa	%xmm0, %xmm5
	paddd	%xmm1, %xmm5
	movdqa	%xmm0, %xmm6
	psrld	$8, %xmm6
	pxor	-48(%rcx,%rax,4), %xmm6
	psrld	$8, %xmm5
	pxor	-32(%rcx,%rax,4), %xmm5
	movdqu	%xmm6, -16(%rsp,%rax,4)
	movdqu	%xmm5, (%rsp,%rax,4)
	movdqa	%xmm0, %xmm5
	paddd	%xmm2, %xmm5
	movdqa	%xmm0, %xmm6
	paddd	%xmm3, %xmm6
	psrld	$8, %xmm5
	pxor	-16(%rcx,%rax,4), %xmm5
	psrld	$8, %xmm6
	pxor	(%rcx,%rax,4), %xmm6
	movdqu	%xmm5, 16(%rsp,%rax,4)
	movdqu	%xmm6, 32(%rsp,%rax,4)
	paddd	%xmm4, %xmm0
	addq	$16, %rax
	cmpq	$268, %rax
	jne	.LBB5_2
	leaq	32(%rsp), %rdx
	movl	$1024, %r8d
	movq	%rsi, %rcx
	callq	memcpy
	movaps	1056(%rsp), %xmm6
	.seh_startepilogue
	addq	$1072, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
.LBB5_4:
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.4(%rip), %rcx
	callq	_RNvNtCs5tl1yFn7Ubu_4core6option13unwrap_failed
	ud2
	.seh_endproc

	.def	_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCsc7RiUQMwbKS_17c07_table_runtime;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCsc7RiUQMwbKS_17c07_table_runtime,unique,6
	.p2align	4
_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCsc7RiUQMwbKS_17c07_table_runtime:
.seh_proc _RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCsc7RiUQMwbKS_17c07_table_runtime
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movq	(%rcx), %rcx
	callq	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECsc7RiUQMwbKS_17c07_table_runtime
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNvCsc7RiUQMwbKS_17c07_table_runtime4main;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCsc7RiUQMwbKS_17c07_table_runtime4main,unique,7
	.globl	_RNvCsc7RiUQMwbKS_17c07_table_runtime4main
	.p2align	4
_RNvCsc7RiUQMwbKS_17c07_table_runtime4main:
.seh_proc _RNvCsc7RiUQMwbKS_17c07_table_runtime4main
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$96, %rsp
	.seh_stackalloc 96
	.seh_endprologue
	movl	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+1024(%rip), %eax
	testl	%eax, %eax
	jne	.LBB7_1
.LBB7_2:
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+4(%rip), %rax
	movq	%rax, 64(%rsp)
	leaq	_RNvXsu_NtNtCs5tl1yFn7Ubu_4core3fmt3nummNtB7_8LowerHex3fmt(%rip), %rsi
	movq	%rsi, 72(%rsp)
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+1020(%rip), %rax
	movq	%rax, 80(%rsp)
	movq	%rsi, 88(%rsp)
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.5(%rip), %rcx
	leaq	64(%rsp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.6(%rip), %rax
	movq	%rax, 48(%rsp)
	movq	$9, 56(%rsp)
	leaq	48(%rsp), %rax
	#APP
	#NO_APP
	movq	48(%rsp), %rcx
	movq	56(%rsp), %rdx
	callq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5crc32
	movl	%eax, 44(%rsp)
	leaq	44(%rsp), %rax
	movq	%rax, 64(%rsp)
	movq	%rsi, 72(%rsp)
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.7(%rip), %rcx
	leaq	64(%rsp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	nop
	.seh_startepilogue
	addq	$96, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
.LBB7_1:
	callq	_RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_
	jmp	.LBB7_2
	.seh_endproc

	.def	_RNvCsc7RiUQMwbKS_17c07_table_runtime5crc32;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCsc7RiUQMwbKS_17c07_table_runtime5crc32,unique,8
	.p2align	4
_RNvCsc7RiUQMwbKS_17c07_table_runtime5crc32:
.seh_proc _RNvCsc7RiUQMwbKS_17c07_table_runtime5crc32
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movl	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE+1024(%rip), %eax
	testl	%eax, %eax
	jne	.LBB8_8
	testq	%rdx, %rdx
	je	.LBB8_9
.LBB8_2:
	movl	$-1, %eax
	cmpq	$1, %rdx
	je	.LBB8_6
	movabsq	$9223372036854775806, %r8
	andq	%rdx, %r8
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE(%rip), %r9
	.p2align	4
.LBB8_4:
	movzbl	(%rcx), %r10d
	xorb	%al, %r10b
	movzbl	%r10b, %r10d
	shrl	$8, %eax
	xorl	(%r9,%r10,4), %eax
	movzbl	1(%rcx), %r10d
	xorb	%al, %r10b
	addq	$2, %rcx
	movzbl	%r10b, %r10d
	shrl	$8, %eax
	xorl	(%r9,%r10,4), %eax
	addq	$-2, %r8
	jne	.LBB8_4
	testb	$1, %dl
	je	.LBB8_7
.LBB8_6:
	movzbl	(%rcx), %ecx
	xorb	%al, %cl
	movzbl	%cl, %ecx
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE(%rip), %rdx
	shrl	$8, %eax
	xorl	(%rdx,%rcx,4), %eax
.LBB8_7:
	notl	%eax
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	retq
.LBB8_8:
	movq	%rcx, %rsi
	movq	%rdx, %rdi
	callq	_RINvMNtNtCse32JJ5O6R1_3std4sync9once_lockINtB3_8OnceLockAmj100_E10initializeNCINvB2_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zEB1z_
	movq	%rdi, %rdx
	movq	%rsi, %rcx
	testq	%rdx, %rdx
	jne	.LBB8_2
.LBB8_9:
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	retq
	.seh_endproc

	.def	main;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,main,unique,9
	.globl	main
	.p2align	4
main:
.seh_proc main
	subq	$56, %rsp
	.seh_stackalloc 56
	.seh_endprologue
	movq	%rdx, %r9
	movslq	%ecx, %r8
	leaq	_RNvCsc7RiUQMwbKS_17c07_table_runtime4main(%rip), %rax
	movq	%rax, 48(%rsp)
	movb	$0, 32(%rsp)
	leaq	anon.41a2039e68f7dfd70d2c510a931083aa.3(%rip), %rdx
	leaq	48(%rsp), %rcx
	callq	_RNvNtCse32JJ5O6R1_3std2rt19lang_start_internal
	nop
	.seh_startepilogue
	addq	$56, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.0,unique,10
	.p2align	3, 0x0
anon.41a2039e68f7dfd70d2c510a931083aa.0:
	.asciz	"\000\000\000\000\000\000\000\000\b\000\000\000\000\000\000\000\b\000\000\000\000\000\000"
	.quad	_RNSNvYNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtBd_4Once15call_once_forceNCINvMNtBf_9once_lockINtB1f_8OnceLockAmj100_E10initializeNCINvB1e_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceTRNtBd_9OnceStateEE9call_once6vtableB2s_
	.quad	_RNCINvMs0_NtNtCse32JJ5O6R1_3std4sync4onceNtB8_4Once15call_once_forceNCINvMNtBa_9once_lockINtB1a_8OnceLockAmj100_E10initializeNCINvB19_11get_or_initNvCsc7RiUQMwbKS_17c07_table_runtime10make_tableE0zE0E0B2n_

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.1,unique,11
anon.41a2039e68f7dfd70d2c510a931083aa.1:
	.asciz	"/rustc/20ddd01716a87c0fcf06ae4752d85a4abc15bcdf/library/std\\src\\sync\\once.rs"

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.2,unique,12
	.p2align	3, 0x0
anon.41a2039e68f7dfd70d2c510a931083aa.2:
	.quad	anon.41a2039e68f7dfd70d2c510a931083aa.1
	.asciz	"L\000\000\000\000\000\000\000\343\000\000\000\024\000\000"

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.3,unique,13
	.p2align	3, 0x0
anon.41a2039e68f7dfd70d2c510a931083aa.3:
	.asciz	"\000\000\000\000\000\000\000\000\b\000\000\000\000\000\000\000\b\000\000\000\000\000\000"
	.quad	_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCsc7RiUQMwbKS_17c07_table_runtime
	.quad	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime
	.quad	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Csc7RiUQMwbKS_17c07_table_runtime

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.4,unique,14
	.p2align	3, 0x0
anon.41a2039e68f7dfd70d2c510a931083aa.4:
	.quad	anon.41a2039e68f7dfd70d2c510a931083aa.1
	.asciz	"L\000\000\000\000\000\000\000\343\000\000\0001\000\000"

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.5,unique,15
anon.41a2039e68f7dfd70d2c510a931083aa.5:
	.asciz	"\013TABLE[1] = \303 \000\200i\n\000\017, TABLE[255] = \303 \000\200i\n\000\001\n"

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.6,unique,16
anon.41a2039e68f7dfd70d2c510a931083aa.6:
	.ascii	"123456789"

	.section	.rdata,"dr",one_only,anon.41a2039e68f7dfd70d2c510a931083aa.7,unique,17
anon.41a2039e68f7dfd70d2c510a931083aa.7:
	.asciz	"\025crc32(\"123456789\") = \303 \000\200i\n\000\001\n"

	.section	.data,"dw",one_only,_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE,unique,18
	.p2align	2, 0x0
_RNvCsc7RiUQMwbKS_17c07_table_runtime5TABLE:
	.zero	1024
	.asciz	"\003\000\000"

	.section	.rdata,"dr",one_only,.crctable,unique,19
	.p2align	4, 0x0
.crctable:
	.long	0
	.long	1996959894
	.long	3993919788
	.long	2567524794
	.long	124634137
	.long	1886057615
	.long	3915621685
	.long	2657392035
	.long	249268274
	.long	2044508324
	.long	3772115230
	.long	2547177864
	.long	162941995
	.long	2125561021
	.long	3887607047
	.long	2428444049
	.long	498536548
	.long	1789927666
	.long	4089016648
	.long	2227061214
	.long	450548861
	.long	1843258603
	.long	4107580753
	.long	2211677639
	.long	325883990
	.long	1684777152
	.long	4251122042
	.long	2321926636
	.long	335633487
	.long	1661365465
	.long	4195302755
	.long	2366115317
	.long	997073096
	.long	1281953886
	.long	3579855332
	.long	2724688242
	.long	1006888145
	.long	1258607687
	.long	3524101629
	.long	2768942443
	.long	901097722
	.long	1119000684
	.long	3686517206
	.long	2898065728
	.long	853044451
	.long	1172266101
	.long	3705015759
	.long	2882616665
	.long	651767980
	.long	1373503546
	.long	3369554304
	.long	3218104598
	.long	565507253
	.long	1454621731
	.long	3485111705
	.long	3099436303
	.long	671266974
	.long	1594198024
	.long	3322730930
	.long	2970347812
	.long	795835527
	.long	1483230225
	.long	3244367275
	.long	3060149565
	.long	1994146192
	.long	31158534
	.long	2563907772
	.long	4023717930
	.long	1907459465
	.long	112637215
	.long	2680153253
	.long	3904427059
	.long	2013776290
	.long	251722036
	.long	2517215374
	.long	3775830040
	.long	2137656763
	.long	141376813
	.long	2439277719
	.long	3865271297
	.long	1802195444
	.long	476864866
	.long	2238001368
	.long	4066508878
	.long	1812370925
	.long	453092731
	.long	2181625025
	.long	4111451223
	.long	1706088902
	.long	314042704
	.long	2344532202
	.long	4240017532
	.long	1658658271
	.long	366619977
	.long	2362670323
	.long	4224994405
	.long	1303535960
	.long	984961486
	.long	2747007092
	.long	3569037538
	.long	1256170817
	.long	1037604311
	.long	2765210733
	.long	3554079995
	.long	1131014506
	.long	879679996
	.long	2909243462
	.long	3663771856
	.long	1141124467
	.long	855842277
	.long	2852801631
	.long	3708648649
	.long	1342533948
	.long	654459306
	.long	3188396048
	.long	3373015174
	.long	1466479909
	.long	544179635
	.long	3110523913
	.long	3462522015
	.long	1591671054
	.long	702138776
	.long	2966460450
	.long	3352799412
	.long	1504918807
	.long	783551873
	.long	3082640443
	.long	3233442989
	.long	3988292384
	.long	2596254646
	.long	62317068
	.long	1957810842
	.long	3939845945
	.long	2647816111
	.long	81470997
	.long	1943803523
	.long	3814918930
	.long	2489596804
	.long	225274430
	.long	2053790376
	.long	3826175755
	.long	2466906013
	.long	167816743
	.long	2097651377
	.long	4027552580
	.long	2265490386
	.long	503444072
	.long	1762050814
	.long	4150417245
	.long	2154129355
	.long	426522225
	.long	1852507879
	.long	4275313526
	.long	2312317920
	.long	282753626
	.long	1742555852
	.long	4189708143
	.long	2394877945
	.long	397917763
	.long	1622183637
	.long	3604390888
	.long	2714866558
	.long	953729732
	.long	1340076626
	.long	3518719985
	.long	2797360999
	.long	1068828381
	.long	1219638859
	.long	3624741850
	.long	2936675148
	.long	906185462
	.long	1090812512
	.long	3747672003
	.long	2825379669
	.long	829329135
	.long	1181335161
	.long	3412177804
	.long	3160834842
	.long	628085408
	.long	1382605366
	.long	3423369109
	.long	3138078467
	.long	570562233
	.long	1426400815
	.long	3317316542
	.long	2998733608
	.long	733239954
	.long	1555261956
	.long	3268935591
	.long	3050360625
	.long	752459403
	.long	1541320221
	.long	2607071920
	.long	3965973030
	.long	1969922972
	.long	40735498
	.long	2617837225
	.long	3943577151
	.long	1913087877
	.long	83908371
	.long	2512341634
	.long	3803740692
	.long	2075208622
	.long	213261112
	.long	2463272603
	.long	3855990285
	.long	2094854071
	.long	198958881
	.long	2262029012
	.long	4057260610
	.long	1759359992
	.long	534414190
	.long	2176718541
	.long	4139329115
	.long	1873836001
	.long	414664567
	.long	2282248934
	.long	4279200368
	.long	1711684554
	.long	285281116
	.long	2405801727
	.long	4167216745
	.long	1634467795
	.long	376229701
	.long	2685067896
	.long	3608007406
	.long	1308918612
	.long	956543938
	.long	2808555105
	.long	3495958263
	.long	1231636301
	.long	1047427035
	.long	2932959818
	.long	3654703836
	.long	1088359270
	.long	936918000
	.long	2847714899
	.long	3736837829
	.long	1202900863
	.long	817233897
	.long	3183342108
	.long	3401237130
	.long	1404277552
	.long	615818150
	.long	3134207493
	.long	3453421203
	.long	1423857449
	.long	601450431
	.long	3009837614
	.long	3294710456
	.long	1567103746
	.long	711928724
	.long	3020668471
	.long	3272380065
	.long	1510334235
	.long	755167117

