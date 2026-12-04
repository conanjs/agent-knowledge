	.def	@feat.00;
	.scl	3;
	.type	0;
	.endef
	.globl	@feat.00
@feat.00 = 0
	.att_syntax
	.file	"b01_alloc_per_call.2627021598b3c88c-cgu.0"
	.def	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call,unique,0
	.p2align	4
_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call:
.Lfunc_begin0:
.seh_proc _RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	.seh_handler __CxxFrameHandler3, @unwind, @except
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	48(%rsp), %rbp
	.seh_setframe %rbp, 48
	.seh_endprologue
	movq	$-2, (%rbp)
	movq	%rcx, -8(%rbp)
	movq	%rdx, -16(%rbp)
	movq	(%rdx), %rax
	testq	%rax, %rax
	je	.LBB0_2
.Ltmp0:
	movq	-8(%rbp), %rcx
	callq	*%rax
	nop
.Ltmp1:
.LBB0_2:
	movq	-8(%rbp), %rsi
	movq	-16(%rbp), %rax
	cmpq	$0, 8(%rax)
	je	.LBB0_7
	cmpl	$17, 16(%rax)
	jb	.LBB0_5
	movq	-8(%rsi), %rsi
.LBB0_5:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rsi, %r8
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	rex64 jmpq	*__imp_HeapFree(%rip)
.LBB0_7:
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.long	$cppxdata$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@IMGREL
	.section	.text,"xr",one_only,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call,unique,0
	.seh_endproc
	.def	"?dtor$6@?0?_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$6@?0?_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@4HA":
.seh_proc "?dtor$6@?0?_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@4HA"
.LBB0_6:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$40, %rsp
	.seh_stackalloc 40
	leaq	48(%rdx), %rbp
	.seh_endprologue
	movq	-8(%rbp), %rcx
	movq	-16(%rbp), %rdx
	callq	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	nop
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
.Lfunc_end0:
	.seh_handlerdata
	.section	.text,"xr",one_only,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call,unique,0
	.seh_endproc
	.section	.xdata,"dr",associative,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call,unique,0
	.p2align	2, 0x0
$cppxdata$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call:
	.long	429065506
	.long	1
	.long	$stateUnwindMap$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@IMGREL
	.long	0
	.long	0
	.long	3
	.long	$ip2state$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@IMGREL
	.long	48
	.long	0
	.long	1
$stateUnwindMap$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call:
	.long	-1
	.long	"?dtor$6@?0?_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call@4HA"@IMGREL
$ip2state$_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call:
	.long	.Lfunc_begin0@IMGREL
	.long	-1
	.long	.Ltmp0@IMGREL
	.long	0
	.long	.Ltmp1@IMGREL
	.long	-1
	.section	.text,"xr",one_only,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call,unique,0

	.def	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtBJ_3MemNtBJ_9SendStore4load0EBJ_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtBJ_3MemNtBJ_9SendStore4load0EBJ_,unique,1
	.p2align	4
_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtBJ_3MemNtBJ_9SendStore4load0EBJ_:
	retq

	.def	_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECs3h5dFb15ioG_18b01_alloc_per_call,unique,2
	.globl	_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECs3h5dFb15ioG_18b01_alloc_per_call
	.p2align	4
_RINvNtCse32JJ5O6R1_3std2rt10lang_startuECs3h5dFb15ioG_18b01_alloc_per_call:
.seh_proc _RINvNtCse32JJ5O6R1_3std2rt10lang_startuECs3h5dFb15ioG_18b01_alloc_per_call
	subq	$56, %rsp
	.seh_stackalloc 56
	.seh_endprologue
	movq	%r8, %rax
	movq	%rdx, %r8
	movq	%rcx, 48(%rsp)
	movb	%r9b, 32(%rsp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.7(%rip), %rdx
	leaq	48(%rsp), %rcx
	movq	%rax, %r9
	callq	_RNvNtCse32JJ5O6R1_3std2rt19lang_start_internal
	nop
	.seh_startepilogue
	addq	$56, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call,unique,3
	.p2align	4
_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call:
.seh_proc _RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call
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

	.def	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call,unique,4
	.p2align	4
_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call:
.seh_proc _RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movq	(%rcx), %rcx
	callq	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_,unique,5
	.p2align	4
_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_:
.Lfunc_begin1:
.seh_proc _RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_
	.seh_handler __CxxFrameHandler3, @unwind, @except
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$104, %rsp
	.seh_stackalloc 104
	leaq	96(%rsp), %rbp
	.seh_setframe %rbp, 96
	.seh_endprologue
	movq	$-2, (%rbp)
	movzbl	12(%rdx), %eax
	testl	%eax, %eax
	jne	.LBB5_1
	movq	%rcx, %rsi
	movq	%rdx, -16(%rbp)
	movl	8(%rdx), %eax
	movl	%eax, -4(%rbp)
	leaq	-4(%rbp), %rax
	movq	%rax, -32(%rbp)
	leaq	_RNvXs8_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impmNtB9_7Display3fmt(%rip), %rax
	movq	%rax, -24(%rbp)
.Ltmp2:
	leaq	anon.8c025b1188de21a43e617f0865de1134.9(%rip), %rdx
	leaq	-56(%rbp), %rcx
	leaq	-32(%rbp), %r8
	callq	_RNvNvNtCsgnJKlIo1UCU_5alloc3fmt6format12format_inner
	nop
.Ltmp3:
	movq	-40(%rbp), %rax
	movq	%rax, 16(%rsi)
	movups	-56(%rbp), %xmm0
	movups	%xmm0, (%rsi)
	movq	-16(%rbp), %rax
	movb	$1, 12(%rax)
	movq	%rsi, %rax
	.seh_startepilogue
	addq	$104, %rsp
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
.LBB5_1:
	leaq	anon.8c025b1188de21a43e617f0865de1134.10(%rip), %rcx
	cmpl	$1, %eax
	jne	.LBB5_6
	callq	_RNvNtNtCs5tl1yFn7Ubu_4core9panicking11panic_const28panic_const_async_fn_resumed
	ud2
.LBB5_6:
	callq	_RNvNtNtCs5tl1yFn7Ubu_4core9panicking11panic_const34panic_const_async_fn_resumed_panic
	ud2
	.seh_handlerdata
	.long	$cppxdata$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@IMGREL
	.section	.text,"xr",one_only,_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_,unique,5
	.seh_endproc
	.def	"?dtor$3@?0?_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$3@?0?_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@4HA":
.seh_proc "?dtor$3@?0?_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@4HA"
.LBB5_3:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$40, %rsp
	.seh_stackalloc 40
	leaq	96(%rdx), %rbp
	.seh_endprologue
	movq	-16(%rbp), %rax
	movb	$2, 12(%rax)
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
.Lfunc_end1:
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_,unique,5
	.seh_endproc
	.section	.xdata,"dr",associative,_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_,unique,1
	.p2align	2, 0x0
$cppxdata$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_:
	.long	429065506
	.long	1
	.long	$stateUnwindMap$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@IMGREL
	.long	0
	.long	0
	.long	3
	.long	$ip2state$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@IMGREL
	.long	96
	.long	0
	.long	1
$stateUnwindMap$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_:
	.long	-1
	.long	"?dtor$3@?0?_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_@4HA"@IMGREL
$ip2state$_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_:
	.long	.Lfunc_begin1@IMGREL
	.long	-1
	.long	.Ltmp2@IMGREL
	.long	0
	.long	.Ltmp3@IMGREL
	.long	-1
	.section	.text,"xr",one_only,_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_,unique,5

	.def	_RNCNvXs2_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_4PlusNtB7_7SendNum3get0B7_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNCNvXs2_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_4PlusNtB7_7SendNum3get0B7_,unique,6
	.p2align	4
_RNCNvXs2_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_4PlusNtB7_7SendNum3get0B7_:
.seh_proc _RNCNvXs2_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_4PlusNtB7_7SendNum3get0B7_
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	testb	$1, 12(%rcx)
	jne	.LBB6_2
	movq	(%rcx), %rax
	movl	(%rax), %edx
	addl	8(%rcx), %edx
	movb	$1, 12(%rcx)
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
.LBB6_2:
	leaq	anon.8c025b1188de21a43e617f0865de1134.11(%rip), %rcx
	callq	_RNvNtNtCs5tl1yFn7Ubu_4core9panicking11panic_const28panic_const_async_fn_resumed
	ud2
	.seh_endproc

	.def	_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCs3h5dFb15ioG_18b01_alloc_per_call,unique,7
	.p2align	4
_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCs3h5dFb15ioG_18b01_alloc_per_call:
.seh_proc _RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCs3h5dFb15ioG_18b01_alloc_per_call
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movq	(%rcx), %rcx
	callq	_RINvNtNtCse32JJ5O6R1_3std3sys9backtrace28___rust_begin_short_backtraceFEuuECs3h5dFb15ioG_18b01_alloc_per_call
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$40, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main;
	.scl	2;
	.type	32;
	.endef
	.globl	__xmm@00000000000000004530000043300000
	.section	.rdata,"dr",discard,__xmm@00000000000000004530000043300000
	.p2align	4, 0x0
__xmm@00000000000000004530000043300000:
	.long	1127219200
	.long	1160773632
	.long	0
	.long	0
	.globl	__xmm@45300000000000004330000000000000
	.section	.rdata,"dr",discard,__xmm@45300000000000004330000000000000
	.p2align	4, 0x0
__xmm@45300000000000004330000000000000:
	.quad	0x4330000000000000
	.quad	0x4530000000000000
	.globl	__real@408f400000000000
	.section	.rdata,"dr",discard,__real@408f400000000000
	.p2align	3, 0x0
__real@408f400000000000:
	.quad	0x408f400000000000
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.globl	_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main
	.p2align	4
_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main:
.Lfunc_begin2:
.seh_proc _RNvCs3h5dFb15ioG_18b01_alloc_per_call4main
	.seh_handler __CxxFrameHandler3, @unwind, @except
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$312, %rsp
	.seh_stackalloc 312
	leaq	128(%rsp), %rbp
	.seh_setframe %rbp, 128
	movdqa	%xmm6, 160(%rbp)
	.seh_savexmm %xmm6, 288
	.seh_endprologue
	movq	$-2, 152(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rbx
	movq	%rbx, 40(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.12(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	leaq	-17(%rbp), %rsi
	movq	%rsi, -72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.13(%rip), %rax
	movq	%rax, -64(%rbp)
	leaq	-72(%rbp), %rax
	#APP
	#NO_APP
	movl	$1, 28(%rbp)
	leaq	28(%rbp), %rax
	movq	%rax, -56(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.14(%rip), %rax
	movq	%rax, -48(%rbp)
	leaq	-56(%rbp), %rax
	#APP
	#NO_APP
	movq	%rsi, -88(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.15(%rip), %rax
	movq	%rax, -80(%rbp)
	leaq	-88(%rbp), %rax
	#APP
	#NO_APP
	callq	_RNvCs6dWlJzLIJ2Z_7___rustc35___rust_no_alloc_shim_is_unstable_v2
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	$16, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc
	testq	%rax, %rax
	je	.LBB8_63
	movq	%rsi, (%rax)
	movl	$0, 8(%rax)
	movq	%rax, 144(%rbp)
	movb	$0, 12(%rax)
	movq	$16, (%rbp)
	movq	%rbp, %rdi
	movq	%rdi, 32(%rbp)
	movq	%rbx, 40(%rbp)
.Ltmp4:
	leaq	anon.8c025b1188de21a43e617f0865de1134.17(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	nop
.Ltmp5:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	144(%rbp), %r8
	callq	*__imp_HeapFree(%rip)
	callq	_RNvCs6dWlJzLIJ2Z_7___rustc35___rust_no_alloc_shim_is_unstable_v2
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	$16, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc
	testq	%rax, %rax
	je	.LBB8_63
	movq	%rax, %rcx
	leaq	28(%rbp), %rax
	movq	%rax, (%rcx)
	movl	$0, 8(%rcx)
	movq	%rcx, 144(%rbp)
	movb	$0, 12(%rcx)
	movq	$16, (%rbp)
	movq	%rdi, 32(%rbp)
	movq	%rbx, 40(%rbp)
.Ltmp6:
	leaq	anon.8c025b1188de21a43e617f0865de1134.18(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	nop
.Ltmp7:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	xorl	%esi, %esi
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	144(%rbp), %r8
	callq	*__imp_HeapFree(%rip)
	movq	$0, (%rbp)
	movq	%rdi, 32(%rbp)
	movq	%rbx, 40(%rbp)
.Ltmp8:
	leaq	anon.8c025b1188de21a43e617f0865de1134.20(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	nop
.Ltmp9:
	leaq	anon.8c025b1188de21a43e617f0865de1134.21(%rip), %rax
	movq	%rax, -16(%rbp)
	movq	$47, -8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	movq	%rax, 136(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rax
	movq	%rax, 144(%rbp)
	leaq	_RNvXs8_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impmNtB9_7Display3fmt(%rip), %r15
	leaq	anon.8c025b1188de21a43e617f0865de1134.9(%rip), %rdi
	leaq	32(%rbp), %rbx
	xorl	%r12d, %r12d
	jmp	.LBB8_6
	.p2align	4
.LBB8_9:
	incl	%esi
	addq	%r13, %r12
	cmpl	$1000, %esi
	je	.LBB8_10
.LBB8_6:
	movl	%esi, 120(%rbp)
	leaq	120(%rbp), %rax
	#APP
	#NO_APP
	movl	120(%rbp), %eax
	movl	%eax, 128(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, (%rbp)
	movq	%r15, 8(%rbp)
	movq	%rbx, %rcx
	movq	%rdi, %rdx
	movq	%rbp, %r8
	callq	_RNvNvNtCsgnJKlIo1UCU_5alloc3fmt6format12format_inner
	movq	32(%rbp), %rax
	cmpq	$-1, %rax
	je	.LBB8_67
	movq	48(%rbp), %r13
	testq	%rax, %rax
	je	.LBB8_9
	movq	40(%rbp), %r14
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%r14, %r8
	callq	*__imp_HeapFree(%rip)
	jmp	.LBB8_9
.LBB8_10:
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	136(%rbp), %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	144(%rbp), %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%r12, 32(%rbp)
	leaq	32(%rbp), %rdi
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	#APP
	#NO_APP
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	movsd	%xmm1, (%rbp)
	leaq	-16(%rbp), %r12
	movq	%r12, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rcx
	movq	%rcx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rcx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rcx, 88(%rbp)
	movq	%rbp, %rax
	movq	%rax, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	movq	-72(%rbp), %rbx
	movq	-64(%rbp), %rax
	leaq	anon.8c025b1188de21a43e617f0865de1134.22(%rip), %rcx
	movq	%rcx, -16(%rbp)
	movq	$36, -8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rcx
	movq	%rcx, -32(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	movq	%rcx, -40(%rbp)
	movq	24(%rax), %rsi
	xorl	%r13d, %r13d
	leaq	anon.8c025b1188de21a43e617f0865de1134.3(%rip), %rax
	movq	%rax, %xmm0
	pshufd	$68, %xmm0, %xmm6
	xorl	%r15d, %r15d
	jmp	.LBB8_11
	.p2align	4
.LBB8_24:
	movq	136(%rbp), %r14
	movq	-8(%r14), %r14
.LBB8_25:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%r14, %r8
	callq	*__imp_HeapFree(%rip)
.LBB8_26:
	incl	%r13d
	addq	%r12, %r15
	leaq	-16(%rbp), %r12
.LBB8_11:
	cmpl	$999, %r13d
	ja	.LBB8_27
	movl	%r13d, 128(%rbp)
	leaq	128(%rbp), %rax
	#APP
	#NO_APP
	movl	128(%rbp), %edx
	movq	%rbx, %rcx
	callq	*%rsi
	movq	%rdx, 144(%rbp)
	movq	24(%rdx), %r9
	movdqa	%xmm6, 32(%rbp)
	movq	$0, 48(%rbp)
.Ltmp22:
	movq	%rbp, %rcx
	movq	%rax, 136(%rbp)
	movq	%rax, %rdx
	movq	%rdi, %r8
	callq	*%r9
	nop
.Ltmp23:
	movq	(%rbp), %rax
	cmpq	$-1, %rax
	je	.LBB8_14
	movq	16(%rbp), %r12
	testq	%rax, %rax
	je	.LBB8_19
	movq	8(%rbp), %r14
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%r14, %r8
	callq	*__imp_HeapFree(%rip)
.LBB8_19:
	movq	144(%rbp), %rax
	movq	(%rax), %rax
	testq	%rax, %rax
	je	.LBB8_21
.Ltmp24:
	movq	136(%rbp), %rcx
	callq	*%rax
	nop
.Ltmp25:
.LBB8_21:
	movq	144(%rbp), %rax
	cmpq	$0, 8(%rax)
	je	.LBB8_26
	cmpl	$17, 16(%rax)
	jae	.LBB8_24
	movq	136(%rbp), %r14
	jmp	.LBB8_25
.LBB8_27:
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	-32(%rbp), %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	-40(%rbp), %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%r15, 32(%rbp)
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rsi
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, (%rbp)
	movq	%r12, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rbx
	movq	%rbx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rbx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rbx, 88(%rbp)
	movq	%rbp, %rax
	movq	%rax, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	leaq	anon.8c025b1188de21a43e617f0865de1134.23(%rip), %rax
	movq	%rax, (%rbp)
	movq	$45, 8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rdx
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	xorl	%eax, %eax
	movl	28(%rbp), %r8d
	xorl	%r9d, %r9d
	.p2align	4
.LBB8_28:
	movl	%r9d, 32(%rbp)
	incl	%r9d
	#APP
	#NO_APP
	movl	32(%rbp), %r10d
	addl	%r8d, %r10d
	addq	%r10, %rax
	cmpl	$1000, %r9d
	jne	.LBB8_28
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %r8
	subq	%rdx, %r8
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rdx
	subq	%rcx, %rdx
	movq	%r8, 120(%rbp)
	movq	%rdx, 128(%rbp)
	movq	%rax, 32(%rbp)
	movq	%r8, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rax
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, -16(%rbp)
	movq	%rbp, %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	movq	%rbx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rbx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rbx, 88(%rbp)
	movq	%r12, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	movq	-56(%rbp), %rbx
	movq	-48(%rbp), %rax
	leaq	anon.8c025b1188de21a43e617f0865de1134.24(%rip), %rcx
	movq	%rcx, (%rbp)
	movq	$35, 8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rcx
	movq	%rcx, -32(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	movq	%rcx, -40(%rbp)
	movq	24(%rax), %rsi
	xorl	%r13d, %r13d
	xorl	%r15d, %r15d
	jmp	.LBB8_30
	.p2align	4
.LBB8_40:
	movq	136(%rbp), %rdi
	movq	-8(%rdi), %rdi
.LBB8_41:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rdi, %r8
	callq	*__imp_HeapFree(%rip)
.LBB8_42:
	incl	%r13d
	movl	%r14d, %eax
	addq	%rax, %r15
.LBB8_30:
	cmpl	$999, %r13d
	ja	.LBB8_43
	movl	%r13d, -16(%rbp)
	#APP
	#NO_APP
	movl	-16(%rbp), %edx
	movq	%rbx, %rcx
	callq	*%rsi
	movq	%rax, %rcx
	movq	%rdx, 144(%rbp)
	movq	24(%rdx), %rax
	movdqa	%xmm6, 32(%rbp)
	movq	$0, 48(%rbp)
.Ltmp16:
	movq	%rcx, 136(%rbp)
	leaq	32(%rbp), %rdx
	callq	*%rax
	nop
.Ltmp17:
	testb	$1, %al
	jne	.LBB8_33
	movl	%edx, %r14d
	movq	144(%rbp), %rax
	movq	(%rax), %rax
	testq	%rax, %rax
	je	.LBB8_37
.Ltmp18:
	movq	136(%rbp), %rcx
	callq	*%rax
	nop
.Ltmp19:
.LBB8_37:
	movq	144(%rbp), %rax
	cmpq	$0, 8(%rax)
	je	.LBB8_42
	cmpl	$17, 16(%rax)
	jae	.LBB8_40
	movq	136(%rbp), %rdi
	jmp	.LBB8_41
.LBB8_43:
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	-32(%rbp), %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	-40(%rbp), %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%r15, 32(%rbp)
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rsi
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, -16(%rbp)
	movq	%rbp, %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rcx
	movq	%rcx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rcx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rcx, 88(%rbp)
	movq	%r12, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	movq	-56(%rbp), %rdi
	movq	-48(%rbp), %rax
	leaq	anon.8c025b1188de21a43e617f0865de1134.25(%rip), %rcx
	movq	%rcx, (%rbp)
	movq	$58, 8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %r12
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %r15
	movq	24(%rax), %rbx
	xorl	%r14d, %r14d
	xorl	%r13d, %r13d
	.p2align	4
.LBB8_44:
	movl	%r13d, 32(%rbp)
	incl	%r13d
	#APP
	#NO_APP
	movl	32(%rbp), %r8d
	movq	%rdi, %rcx
	movq	%rbx, %rdx
	callq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn
	movl	%eax, %eax
	addq	%rax, %r14
	cmpl	$1000, %r13d
	jne	.LBB8_44
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	%r12, %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	%r15, %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%r14, 32(%rbp)
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rsi
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, -16(%rbp)
	movq	%rbp, %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rcx
	movq	%rcx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rcx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rcx, 88(%rbp)
	leaq	-16(%rbp), %rax
	movq	%rax, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	leaq	anon.8c025b1188de21a43e617f0865de1134.26(%rip), %rax
	movq	%rax, (%rbp)
	movq	$75, 8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %r15
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rax
	movq	%rax, 144(%rbp)
	xorl	%ebx, %ebx
	movl	28(%rbp), %r12d
	xorl	%r13d, %r13d
	.p2align	4
.LBB8_46:
	movl	%r13d, 32(%rbp)
	#APP
	#NO_APP
	movl	32(%rbp), %r14d
	callq	_RNvCs6dWlJzLIJ2Z_7___rustc35___rust_no_alloc_shim_is_unstable_v2
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	$16, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc
	testq	%rax, %rax
	je	.LBB8_63
	movq	%rax, %rdi
	incl	%r13d
	leaq	28(%rbp), %rax
	movq	%rax, (%rdi)
	movl	%r14d, 8(%rdi)
	movb	$1, 12(%rdi)
	addl	%r12d, %r14d
	addq	%r14, %rbx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rdi, %r8
	callq	*__imp_HeapFree(%rip)
	cmpl	$1000, %r13d
	jne	.LBB8_46
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	%r15, %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	144(%rbp), %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%rbx, 32(%rbp)
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rdi
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, -16(%rbp)
	movq	%rbp, %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rcx
	movq	%rcx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rcx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rcx, 88(%rbp)
	leaq	-16(%rbp), %r12
	movq	%r12, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	movq	-88(%rbp), %rbx
	movq	-80(%rbp), %rax
	leaq	anon.8c025b1188de21a43e617f0865de1134.27(%rip), %rcx
	movq	%rcx, (%rbp)
	movq	$34, 8(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rcx
	movq	%rcx, -32(%rbp)
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	movq	%rcx, -40(%rbp)
	movq	24(%rax), %rsi
	xorl	%r13d, %r13d
	xorl	%r15d, %r15d
	jmp	.LBB8_49
	.p2align	4
.LBB8_59:
	movq	136(%rbp), %r12
	movq	-8(%r12), %r12
.LBB8_60:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%r12, %r8
	callq	*__imp_HeapFree(%rip)
.LBB8_61:
	incl	%r13d
	movl	%r14d, %eax
	addq	%rax, %r15
.LBB8_49:
	cmpl	$999, %r13d
	ja	.LBB8_62
	movl	%r13d, -16(%rbp)
	leaq	-16(%rbp), %rax
	#APP
	#NO_APP
	movl	-16(%rbp), %edx
	movq	%rbx, %rcx
	callq	*%rsi
	movq	%rax, %rcx
	movq	%rdx, 144(%rbp)
	movq	24(%rdx), %rax
	movdqa	%xmm6, 32(%rbp)
	movq	$0, 48(%rbp)
.Ltmp10:
	movq	%rcx, 136(%rbp)
	movq	%rdi, %rdx
	callq	*%rax
	nop
.Ltmp11:
	testb	$1, %al
	jne	.LBB8_52
	movl	%edx, %r14d
	movq	144(%rbp), %rax
	movq	(%rax), %rax
	testq	%rax, %rax
	je	.LBB8_56
.Ltmp12:
	movq	136(%rbp), %rcx
	callq	*%rax
	nop
.Ltmp13:
.LBB8_56:
	movq	144(%rbp), %rax
	cmpq	$0, 8(%rax)
	je	.LBB8_61
	cmpl	$17, 16(%rax)
	jae	.LBB8_59
	movq	136(%rbp), %r12
	jmp	.LBB8_60
.LBB8_62:
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip), %rax
	subq	-32(%rbp), %rax
	movq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip), %rcx
	subq	-40(%rbp), %rcx
	movq	%rax, 120(%rbp)
	movq	%rcx, 128(%rbp)
	movq	%r15, 32(%rbp)
	movq	%rax, %xmm0
	punpckldq	__xmm@00000000000000004530000043300000(%rip), %xmm0
	leaq	32(%rbp), %rax
	subpd	__xmm@45300000000000004330000000000000(%rip), %xmm0
	movapd	%xmm0, %xmm1
	unpckhpd	%xmm0, %xmm1
	addsd	%xmm0, %xmm1
	divsd	__real@408f400000000000(%rip), %xmm1
	#APP
	#NO_APP
	movsd	%xmm1, -16(%rbp)
	movq	%rbp, %rax
	movq	%rax, 32(%rbp)
	leaq	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call(%rip), %rax
	movq	%rax, 40(%rbp)
	leaq	120(%rbp), %rax
	movq	%rax, 48(%rbp)
	leaq	_RNvXsi_NtNtNtCs5tl1yFn7Ubu_4core3fmt3num3impjNtB9_7Display3fmt(%rip), %rcx
	movq	%rcx, 56(%rbp)
	leaq	128(%rbp), %rax
	movq	%rax, 64(%rbp)
	movq	%rcx, 72(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.0(%rip), %rax
	movq	%rax, 80(%rbp)
	movq	%rcx, 88(%rbp)
	leaq	-16(%rbp), %rax
	movq	%rax, 96(%rbp)
	leaq	_RNvXs7_NtNtCs5tl1yFn7Ubu_4core3fmt5floatdNtB7_7Display3fmt(%rip), %rax
	movq	%rax, 104(%rbp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.1(%rip), %rcx
	leaq	32(%rbp), %rdx
	callq	_RNvNtNtCse32JJ5O6R1_3std2io5stdio6__print
	movaps	160(%rbp), %xmm6
	.seh_startepilogue
	addq	$312, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
.LBB8_63:
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtCsgnJKlIo1UCU_5alloc5alloc18handle_alloc_error
	ud2
.LBB8_67:
	leaq	anon.8c025b1188de21a43e617f0865de1134.4(%rip), %rcx
	leaq	anon.8c025b1188de21a43e617f0865de1134.6(%rip), %r8
	movl	$99, %edx
	callq	_RNvNtCs5tl1yFn7Ubu_4core9panicking9panic_fmt
	ud2
.LBB8_14:
.Ltmp26:
	leaq	anon.8c025b1188de21a43e617f0865de1134.4(%rip), %rcx
	leaq	anon.8c025b1188de21a43e617f0865de1134.6(%rip), %r8
	movl	$99, %edx
	callq	_RNvNtCs5tl1yFn7Ubu_4core9panicking9panic_fmt
	nop
.Ltmp27:
	jmp	.LBB8_15
.LBB8_33:
.Ltmp20:
	leaq	anon.8c025b1188de21a43e617f0865de1134.4(%rip), %rcx
	leaq	anon.8c025b1188de21a43e617f0865de1134.6(%rip), %r8
	movl	$99, %edx
	callq	_RNvNtCs5tl1yFn7Ubu_4core9panicking9panic_fmt
	nop
.Ltmp21:
	jmp	.LBB8_15
.LBB8_52:
.Ltmp14:
	leaq	anon.8c025b1188de21a43e617f0865de1134.4(%rip), %rcx
	leaq	anon.8c025b1188de21a43e617f0865de1134.6(%rip), %r8
	movl	$99, %edx
	callq	_RNvNtCs5tl1yFn7Ubu_4core9panicking9panic_fmt
	nop
.Ltmp15:
.LBB8_15:
	ud2
	.seh_handlerdata
	.long	$cppxdata$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@IMGREL
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$16@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$16@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$16@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_16:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$34@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$34@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$34@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_34:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$53@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$53@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$53@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_53:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$64@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$64@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$64@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_64:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	leaq	anon.8c025b1188de21a43e617f0865de1134.16(%rip), %rdx
	movq	144(%rbp), %rcx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$65@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$65@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$65@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_65:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	leaq	anon.8c025b1188de21a43e617f0865de1134.8(%rip), %rdx
	movq	144(%rbp), %rcx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$66@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$66@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$66@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_66:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	leaq	anon.8c025b1188de21a43e617f0865de1134.19(%rip), %rdx
	movl	$1, %ecx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$68@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$68@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$68@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_68:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$69@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$69@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$69@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_69:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.def	"?dtor$70@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$70@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA":
.seh_proc "?dtor$70@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"
.LBB8_70:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%r15
	.seh_pushreg %r15
	pushq	%r14
	.seh_pushreg %r14
	pushq	%r13
	.seh_pushreg %r13
	pushq	%r12
	.seh_pushreg %r12
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	pushq	%rbx
	.seh_pushreg %rbx
	subq	$56, %rsp
	.seh_stackalloc 56
	leaq	128(%rdx), %rbp
	movdqa	%xmm6, 32(%rsp)
	.seh_savexmm %xmm6, 32
	.seh_endprologue
	movq	136(%rbp), %rcx
	movq	144(%rbp), %rdx
	callq	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	movaps	32(%rsp), %xmm6
	.seh_startepilogue
	addq	$56, %rsp
	popq	%rbx
	popq	%rdi
	popq	%rsi
	popq	%r12
	popq	%r13
	popq	%r14
	popq	%r15
	popq	%rbp
	.seh_endepilogue
	retq
.Lfunc_end2:
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8
	.seh_endproc
	.section	.xdata,"dr",associative,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,2
	.p2align	2, 0x0
$cppxdata$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main:
	.long	429065506
	.long	9
	.long	$stateUnwindMap$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@IMGREL
	.long	0
	.long	0
	.long	21
	.long	$ip2state$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@IMGREL
	.long	280
	.long	0
	.long	1
$stateUnwindMap$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main:
	.long	-1
	.long	"?dtor$64@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$65@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$66@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$16@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$68@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$34@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$69@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$53@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
	.long	-1
	.long	"?dtor$70@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main@4HA"@IMGREL
$ip2state$_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main:
	.long	.Lfunc_begin2@IMGREL
	.long	-1
	.long	.Ltmp4@IMGREL
	.long	0
	.long	.Ltmp5@IMGREL
	.long	-1
	.long	.Ltmp6@IMGREL
	.long	1
	.long	.Ltmp7@IMGREL
	.long	-1
	.long	.Ltmp8@IMGREL
	.long	2
	.long	.Ltmp9@IMGREL
	.long	-1
	.long	.Ltmp22@IMGREL
	.long	3
	.long	.Ltmp23@IMGREL
	.long	-1
	.long	.Ltmp24@IMGREL
	.long	4
	.long	.Ltmp25@IMGREL
	.long	-1
	.long	.Ltmp16@IMGREL
	.long	5
	.long	.Ltmp18@IMGREL
	.long	6
	.long	.Ltmp19@IMGREL
	.long	-1
	.long	.Ltmp10@IMGREL
	.long	7
	.long	.Ltmp12@IMGREL
	.long	8
	.long	.Ltmp13@IMGREL
	.long	-1
	.long	.Ltmp26@IMGREL
	.long	3
	.long	.Ltmp20@IMGREL
	.long	5
	.long	.Ltmp14@IMGREL
	.long	7
	.long	.Ltmp15@IMGREL
	.long	-1
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main,unique,8

	.def	_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,9
	.p2align	4
_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn:
.Lfunc_begin3:
.seh_proc _RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn
	.seh_handler __CxxFrameHandler3, @unwind, @except
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$96, %rsp
	.seh_stackalloc 96
	leaq	96(%rsp), %rbp
	.seh_setframe %rbp, 96
	.seh_endprologue
	movq	$-2, -8(%rbp)
	movq	%rdx, %rax
	movl	%r8d, %edx
	callq	*%rax
	movq	%rdx, -24(%rbp)
	movq	24(%rdx), %r8
	leaq	anon.8c025b1188de21a43e617f0865de1134.3(%rip), %rcx
	movq	%rcx, -56(%rbp)
	movq	%rcx, -48(%rbp)
	movq	$0, -40(%rbp)
.Ltmp28:
	leaq	-56(%rbp), %rdx
	movq	%rax, -16(%rbp)
	movq	%rax, %rcx
	callq	*%r8
	nop
.Ltmp29:
	testb	$1, %al
	jne	.LBB9_2
	movl	%edx, %esi
	movq	-24(%rbp), %rax
	movq	(%rax), %rax
	testq	%rax, %rax
	je	.LBB9_7
.Ltmp30:
	movq	-16(%rbp), %rcx
	callq	*%rax
	nop
.Ltmp31:
.LBB9_7:
	movq	-24(%rbp), %rax
	cmpq	$0, 8(%rax)
	je	.LBB9_12
	cmpl	$17, 16(%rax)
	jae	.LBB9_10
	movq	-16(%rbp), %rdi
	jmp	.LBB9_11
.LBB9_10:
	movq	-16(%rbp), %rdi
	movq	-8(%rdi), %rdi
.LBB9_11:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rdi, %r8
	callq	*__imp_HeapFree(%rip)
.LBB9_12:
	movl	%esi, %eax
	.seh_startepilogue
	addq	$96, %rsp
	popq	%rdi
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
.LBB9_2:
.Ltmp32:
	leaq	anon.8c025b1188de21a43e617f0865de1134.4(%rip), %rcx
	leaq	anon.8c025b1188de21a43e617f0865de1134.6(%rip), %r8
	movl	$99, %edx
	callq	_RNvNtCs5tl1yFn7Ubu_4core9panicking9panic_fmt
	nop
.Ltmp33:
	ud2
	.seh_handlerdata
	.long	$cppxdata$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@IMGREL
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,9
	.seh_endproc
	.def	"?dtor$4@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$4@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA":
.seh_proc "?dtor$4@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA"
.LBB9_4:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$32, %rsp
	.seh_stackalloc 32
	leaq	96(%rdx), %rbp
	.seh_endprologue
	movq	-16(%rbp), %rcx
	movq	-24(%rbp), %rdx
	callq	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueINtNtB4_3pin3PinINtNtCsgnJKlIo1UCU_5alloc5boxed3BoxDNtNtNtB4_6future6future6Futurep6OutputNtNtBW_6string6StringNtNtB4_6marker4SendEL_EEECs3h5dFb15ioG_18b01_alloc_per_call
	nop
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rdi
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,9
	.seh_endproc
	.def	"?dtor$13@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA";
	.scl	3;
	.type	32;
	.endef
	.p2align	4
"?dtor$13@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA":
.seh_proc "?dtor$13@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA"
.LBB9_13:
	movq	%rdx, 16(%rsp)
	pushq	%rbp
	.seh_pushreg %rbp
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$32, %rsp
	.seh_stackalloc 32
	leaq	96(%rdx), %rbp
	.seh_endprologue
	movq	-16(%rbp), %rcx
	movq	-24(%rbp), %rdx
	callq	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	nop
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rdi
	popq	%rsi
	popq	%rbp
	.seh_endepilogue
	retq
.Lfunc_end3:
	.seh_handlerdata
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,9
	.seh_endproc
	.section	.xdata,"dr",associative,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,3
	.p2align	2, 0x0
$cppxdata$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn:
	.long	429065506
	.long	2
	.long	$stateUnwindMap$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@IMGREL
	.long	0
	.long	0
	.long	6
	.long	$ip2state$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@IMGREL
	.long	88
	.long	0
	.long	1
$stateUnwindMap$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn:
	.long	-1
	.long	"?dtor$4@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA"@IMGREL
	.long	-1
	.long	"?dtor$13@?0?_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn@4HA"@IMGREL
$ip2state$_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn:
	.long	.Lfunc_begin3@IMGREL
	.long	-1
	.long	.Ltmp28@IMGREL
	.long	0
	.long	.Ltmp30@IMGREL
	.long	1
	.long	.Ltmp31@IMGREL
	.long	-1
	.long	.Ltmp32@IMGREL
	.long	0
	.long	.Ltmp33@IMGREL
	.long	-1
	.section	.text,"xr",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call9drive_dyn,unique,9

	.def	_RNvCs6dWlJzLIJ2Z_7___rustc12___rust_alloc;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCs6dWlJzLIJ2Z_7___rustc12___rust_alloc,unique,10
	.globl	_RNvCs6dWlJzLIJ2Z_7___rustc12___rust_alloc
	.p2align	4
_RNvCs6dWlJzLIJ2Z_7___rustc12___rust_alloc:
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	movq	%rcx, %rax
	lock		addq	%rcx, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movq	%rdx, %rcx
	movq	%rax, %rdx
	jmp	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc

	.def	_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_dealloc;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_dealloc,unique,11
	.globl	_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_dealloc
	.p2align	4
_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_dealloc:
.seh_proc _RNvCs6dWlJzLIJ2Z_7___rustc14___rust_dealloc
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$32, %rsp
	.seh_stackalloc 32
	.seh_endprologue
	movq	%rcx, %rsi
	cmpq	$17, %r8
	jb	.LBB11_2
	movq	-8(%rsi), %rsi
.LBB11_2:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rsi, %r8
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	rex64 jmpq	*__imp_HeapFree(%rip)
	.seh_endproc

	.def	_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_realloc;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_realloc,unique,12
	.globl	_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_realloc
	.p2align	4
_RNvCs6dWlJzLIJ2Z_7___rustc14___rust_realloc:
.seh_proc _RNvCs6dWlJzLIJ2Z_7___rustc14___rust_realloc
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movq	%rdx, %rax
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	%r9, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	cmpq	%rdx, %r9
	cmpq	$17, %r8
	jae	.LBB12_2
	movq	%r9, %rsi
	movq	%rcx, %rdi
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rdi, %r8
	movq	%rsi, %r9
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	rex64 jmpq	*__imp_HeapReAlloc(%rip)
.LBB12_2:
	movq	%r8, %rdx
	movq	%rax, %r8
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	jmp	_RNvNtNtCse32JJ5O6R1_3std3sys5alloc16realloc_fallback
	.seh_endproc

	.def	_RNvCs6dWlJzLIJ2Z_7___rustc19___rust_alloc_zeroed;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvCs6dWlJzLIJ2Z_7___rustc19___rust_alloc_zeroed,unique,13
	.globl	_RNvCs6dWlJzLIJ2Z_7___rustc19___rust_alloc_zeroed
	.p2align	4
_RNvCs6dWlJzLIJ2Z_7___rustc19___rust_alloc_zeroed:
.seh_proc _RNvCs6dWlJzLIJ2Z_7___rustc19___rust_alloc_zeroed
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$32, %rsp
	.seh_stackalloc 32
	.seh_endprologue
	movq	%rcx, %r8
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	%rcx, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	cmpq	$17, %rdx
	jae	.LBB13_2
	movl	$8, %edx
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	jmp	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows18process_heap_alloc
.LBB13_2:
	movq	%rdx, %rsi
	addq	%rdx, %r8
	movl	$8, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows18process_heap_alloc
	testq	%rax, %rax
	je	.LBB13_4
	leaq	-1(%rsi), %rcx
	movq	%rax, %rdx
	andq	%rax, %rcx
	subq	%rcx, %rsi
	addq	%rsi, %rax
	movq	%rdx, -8(%rdx,%rsi)
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
.LBB13_4:
	xorl	%eax, %eax
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_3ZstNtB5_6DynNum3getB5_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_3ZstNtB5_6DynNum3getB5_,unique,14
	.p2align	4
_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_3ZstNtB5_6DynNum3getB5_:
	leaq	anon.8c025b1188de21a43e617f0865de1134.19(%rip), %rdx
	movl	$1, %eax
	retq

	.def	_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_4PlusNtB5_6DynNum3getB5_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_4PlusNtB5_6DynNum3getB5_,unique,15
	.p2align	4
_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_4PlusNtB5_6DynNum3getB5_:
.seh_proc _RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_4PlusNtB5_6DynNum3getB5_
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movl	%edx, %esi
	movq	%rcx, %rdi
	callq	_RNvCs6dWlJzLIJ2Z_7___rustc35___rust_no_alloc_shim_is_unstable_v2
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	$16, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc
	testq	%rax, %rax
	je	.LBB15_1
	movq	%rdi, (%rax)
	movl	%esi, 8(%rax)
	movb	$0, 12(%rax)
	leaq	anon.8c025b1188de21a43e617f0865de1134.8(%rip), %rdx
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	retq
.LBB15_1:
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtCsgnJKlIo1UCU_5alloc5alloc18handle_alloc_error
	ud2
	.seh_endproc

	.def	_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call,unique,16
	.p2align	4
_RNvXs1i_NtCs5tl1yFn7Ubu_4core3fmtReNtB6_7Display3fmtCs3h5dFb15ioG_18b01_alloc_per_call:
	movq	%rdx, %r8
	movq	(%rcx), %rax
	movq	8(%rcx), %rdx
	movq	%rax, %rcx
	jmp	_RNvXsi_NtCs5tl1yFn7Ubu_4core3fmteNtB5_7Display3fmt

	.def	_RNvXs3_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_5SevenNtNtNtCs5tl1yFn7Ubu_4core6future6future6Future4poll;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs3_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_5SevenNtNtNtCs5tl1yFn7Ubu_4core6future6future6Future4poll,unique,17
	.p2align	4
_RNvXs3_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_5SevenNtNtNtCs5tl1yFn7Ubu_4core6future6future6Future4poll:
	xorl	%eax, %eax
	movl	$7, %edx
	retq

	.def	_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call,unique,18
	.p2align	4
_RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call:
.seh_proc _RNvXs8_NtCsgnJKlIo1UCU_5alloc5boxedINtB5_3BoxDNtNtNtCs5tl1yFn7Ubu_4core6future6future6Futurep6OutputNtNtB7_6string6StringNtNtBO_6marker4SendEL_ENtNtNtBO_3ops4drop4Drop4dropCs3h5dFb15ioG_18b01_alloc_per_call
	pushq	%rsi
	.seh_pushreg %rsi
	subq	$32, %rsp
	.seh_stackalloc 32
	.seh_endprologue
	cmpq	$0, 8(%rdx)
	je	.LBB18_4
	movq	%rcx, %rsi
	cmpl	$17, 16(%rdx)
	jb	.LBB18_3
	movq	-8(%rsi), %rsi
.LBB18_3:
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows16get_process_heap
	movq	%rax, %rcx
	xorl	%edx, %edx
	movq	%rsi, %r8
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	rex64 jmpq	*__imp_HeapFree(%rip)
.LBB18_4:
	.seh_startepilogue
	addq	$32, %rsp
	popq	%rsi
	.seh_endepilogue
	retq
	.seh_endproc

	.def	_RNvXs_Cs3h5dFb15ioG_18b01_alloc_per_callNtB4_3MemNtB4_8DynStore4loadB4_;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvXs_Cs3h5dFb15ioG_18b01_alloc_per_callNtB4_3MemNtB4_8DynStore4loadB4_,unique,19
	.p2align	4
_RNvXs_Cs3h5dFb15ioG_18b01_alloc_per_callNtB4_3MemNtB4_8DynStore4loadB4_:
.seh_proc _RNvXs_Cs3h5dFb15ioG_18b01_alloc_per_callNtB4_3MemNtB4_8DynStore4loadB4_
	pushq	%rsi
	.seh_pushreg %rsi
	pushq	%rdi
	.seh_pushreg %rdi
	subq	$40, %rsp
	.seh_stackalloc 40
	.seh_endprologue
	movl	%edx, %esi
	movq	%rcx, %rdi
	callq	_RNvCs6dWlJzLIJ2Z_7___rustc35___rust_no_alloc_shim_is_unstable_v2
	lock		incq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS(%rip)
	lock		addq	$16, _RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES(%rip)
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtNtNtCse32JJ5O6R1_3std3sys5alloc7windows5alloc
	testq	%rax, %rax
	je	.LBB19_1
	movq	%rdi, (%rax)
	movl	%esi, 8(%rax)
	movb	$0, 12(%rax)
	leaq	anon.8c025b1188de21a43e617f0865de1134.16(%rip), %rdx
	.seh_startepilogue
	addq	$40, %rsp
	popq	%rdi
	popq	%rsi
	.seh_endepilogue
	retq
.LBB19_1:
	movl	$8, %ecx
	movl	$16, %edx
	callq	_RNvNtCsgnJKlIo1UCU_5alloc5alloc18handle_alloc_error
	ud2
	.seh_endproc

	.def	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLE0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLE0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call,unique,20
	.p2align	4
_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLE0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call:
	leaq	anon.8c025b1188de21a43e617f0865de1134.2(%rip), %rax
	xorl	%edx, %edx
	retq

	.def	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call;
	.scl	3;
	.type	32;
	.endef
	.section	.text,"xr",one_only,_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call,unique,21
	.p2align	4
_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call:
	retq

	.def	main;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",one_only,main,unique,22
	.globl	main
	.p2align	4
main:
.seh_proc main
	subq	$56, %rsp
	.seh_stackalloc 56
	.seh_endprologue
	movq	%rdx, %r9
	movslq	%ecx, %r8
	leaq	_RNvCs3h5dFb15ioG_18b01_alloc_per_call4main(%rip), %rax
	movq	%rax, 48(%rsp)
	movb	$0, 32(%rsp)
	leaq	anon.8c025b1188de21a43e617f0865de1134.7(%rip), %rdx
	leaq	48(%rsp), %rcx
	callq	_RNvNtCse32JJ5O6R1_3std2rt19lang_start_internal
	nop
	.seh_startepilogue
	addq	$56, %rsp
	.seh_endepilogue
	retq
	.seh_endproc

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.0,unique,23
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.0:
	.asciz	"\350\003\000\000\000\000\000"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.1,unique,24
anon.8c025b1188de21a43e617f0865de1134.1:
	.asciz	"\300\002: \300\016 allocations, \300\n bytes in \300\b calls (\305 \000\000p\002\000\027 allocations per call)\n"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.2,unique,25
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.2:
	.quad	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLE0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call
	.quad	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call
	.quad	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call
	.quad	_RNvYNCNvNvMNtNtCs5tl1yFn7Ubu_4core4task4wakeNtB9_8RawWaker4NOOP6VTABLEs0_0INtNtNtBd_3ops8function6FnOnceTPuEE9call_onceCs3h5dFb15ioG_18b01_alloc_per_call

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.3,unique,26
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.3:
	.quad	anon.8c025b1188de21a43e617f0865de1134.2
	.zero	8

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.4,unique,27
anon.8c025b1188de21a43e617f0865de1134.4:
	.ascii	"expected the future to be ready on the first poll"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.5,unique,28
anon.8c025b1188de21a43e617f0865de1134.5:
	.asciz	"src/b01_alloc_per_call.rs"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.6,unique,29
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.6:
	.quad	anon.8c025b1188de21a43e617f0865de1134.5
	.asciz	"\031\000\000\000\000\000\000\000H\000\000\000\032\000\000"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.7,unique,30
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.7:
	.asciz	"\000\000\000\000\000\000\000\000\b\000\000\000\000\000\000\000\b\000\000\000\000\000\000"
	.quad	_RNSNvYNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0INtNtNtCs5tl1yFn7Ubu_4core3ops8function6FnOnceuE9call_once6vtableCs3h5dFb15ioG_18b01_alloc_per_call
	.quad	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call
	.quad	_RNCINvNtCse32JJ5O6R1_3std2rt10lang_startuE0Cs3h5dFb15ioG_18b01_alloc_per_call

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.8,unique,31
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.8:
	.quad	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtBJ_3MemNtBJ_9SendStore4load0EBJ_
	.asciz	"\020\000\000\000\000\000\000\000\b\000\000\000\000\000\000"
	.quad	_RNCNvXs2_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_4PlusNtB7_7SendNum3get0B7_

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.9,unique,32
anon.8c025b1188de21a43e617f0865de1134.9:
	.asciz	"\004mem-\300"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.10,unique,33
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.10:
	.quad	anon.8c025b1188de21a43e617f0865de1134.5
	.asciz	"\031\000\000\000\000\000\000\0000\000\000\000C\000\000"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.11,unique,34
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.11:
	.quad	anon.8c025b1188de21a43e617f0865de1134.5
	.asciz	"\031\000\000\000\000\000\000\000:\000\000\000>\000\000"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.12,unique,35
anon.8c025b1188de21a43e617f0865de1134.12:
	.asciz	"\004N = \300\001\n"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.13,unique,36
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.13:
	.asciz	"\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\001\000\000\000\000\000\000"
	.quad	_RNvXs_Cs3h5dFb15ioG_18b01_alloc_per_callNtB4_3MemNtB4_8DynStore4loadB4_

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.14,unique,37
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.14:
	.asciz	"\000\000\000\000\000\000\000\000\004\000\000\000\000\000\000\000\004\000\000\000\000\000\000"
	.quad	_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_4PlusNtB5_6DynNum3getB5_

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.15,unique,38
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.15:
	.asciz	"\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\001\000\000\000\000\000\000"
	.quad	_RNvXs1_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_3ZstNtB5_6DynNum3getB5_

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.16,unique,39
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.16:
	.quad	_RINvNtCs5tl1yFn7Ubu_4core3ptr9drop_glueNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtBJ_3MemNtBJ_9SendStore4load0EBJ_
	.asciz	"\020\000\000\000\000\000\000\000\b\000\000\000\000\000\000"
	.quad	_RNCNvXs0_Cs3h5dFb15ioG_18b01_alloc_per_callNtB7_3MemNtB7_9SendStore4load0B7_

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.17,unique,40
anon.8c025b1188de21a43e617f0865de1134.17:
	.asciz	"1size_of_val of the boxed future (Mem / String) = \300\007 bytes\n"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.18,unique,41
anon.8c025b1188de21a43e617f0865de1134.18:
	.asciz	"/size_of_val of the boxed future (Plus / u32) = \300\007 bytes\n"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.19,unique,42
	.p2align	3, 0x0
anon.8c025b1188de21a43e617f0865de1134.19:
	.asciz	"\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\000\001\000\000\000\000\000\000"
	.quad	_RNvXs3_Cs3h5dFb15ioG_18b01_alloc_per_callNtB5_5SevenNtNtNtCs5tl1yFn7Ubu_4core6future6future6Future4poll

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.20,unique,43
anon.8c025b1188de21a43e617f0865de1134.20:
	.asciz	"0size_of_val of the boxed future (Zst / Seven) = \300\007 bytes\n"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.21,unique,44
anon.8c025b1188de21a43e617f0865de1134.21:
	.ascii	"1 Mem, SendStore::load, static call, no adapter"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.22,unique,45
anon.8c025b1188de21a43e617f0865de1134.22:
	.ascii	"2 Mem, adapter through &dyn DynStore"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.23,unique,46
anon.8c025b1188de21a43e617f0865de1134.23:
	.ascii	"3 Plus, SendNum::get, static call, no adapter"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.24,unique,47
anon.8c025b1188de21a43e617f0865de1134.24:
	.ascii	"4 Plus, adapter through &dyn DynNum"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.25,unique,48
anon.8c025b1188de21a43e617f0865de1134.25:
	.ascii	"5 Plus, adapter through &dyn DynNum, out-of-line drive_dyn"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.26,unique,49
anon.8c025b1188de21a43e617f0865de1134.26:
	.ascii	"6 Plus, adapter called on the concrete type (DynNum::get(&plus, k), no dyn)"

	.section	.rdata,"dr",one_only,anon.8c025b1188de21a43e617f0865de1134.27,unique,50
anon.8c025b1188de21a43e617f0865de1134.27:
	.ascii	"7 Zst, adapter through &dyn DynNum"

	.section	.bss,"bw",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES,unique,51
	.p2align	3, 0x0
_RNvCs3h5dFb15ioG_18b01_alloc_per_call5BYTES:
	.zero	8

	.section	.bss,"bw",one_only,_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS,unique,52
	.p2align	3, 0x0
_RNvCs3h5dFb15ioG_18b01_alloc_per_call6ALLOCS:
	.zero	8

	.globl	_fltused
