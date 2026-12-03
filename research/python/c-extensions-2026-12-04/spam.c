/* Multi-phase initialization (PEP 489): PyInit_spam returns a PyModuleDef
   through PyModuleDef_Init, and the module is filled in by a Py_mod_exec
   slot. Declares support for subinterpreters with their own GIL, and for
   running without the GIL. Builds as a version-specific module, or with
   -DPy_LIMITED_API=0x030F0000 as an abi3 (Stable ABI) module. */
#define PY_SSIZE_T_CLEAN
#include <Python.h>

typedef struct { PyObject *error; } spam_state;   /* per-module state, no globals */

static PyObject *spam_add(PyObject *module, PyObject *args) {
    long a, b;
    if (!PyArg_ParseTuple(args, "ll", &a, &b))
        return NULL;                                /* exception already set */
    if ((b > 0 && a > LONG_MAX - b) || (b < 0 && a < LONG_MIN - b)) {
        spam_state *st = PyModule_GetState(module);
        PyErr_SetString(st->error, "add overflowed a C long");
        return NULL;
    }
    return PyLong_FromLong(a + b);
}

static PyMethodDef spam_methods[] = {
    {"add", spam_add, METH_VARARGS, "add(a, b) -> int, using C longs"},
    {NULL, NULL, 0, NULL}
};

static int spam_exec(PyObject *m) {
    spam_state *st = PyModule_GetState(m);
    st->error = PyErr_NewException("spam.OverflowError", PyExc_ArithmeticError, NULL);
    if (st->error == NULL) return -1;
    if (PyModule_AddObjectRef(m, "OverflowError", st->error) < 0) return -1;
#ifdef Py_LIMITED_API
    return PyModule_AddStringConstant(m, "build", "abi3");
#else
    return PyModule_AddStringConstant(m, "build", "version-specific");
#endif
}

static int spam_traverse(PyObject *m, visitproc visit, void *arg) {
    spam_state *st = PyModule_GetState(m);
    Py_VISIT(st->error);
    return 0;
}
static int spam_clear(PyObject *m) {
    spam_state *st = PyModule_GetState(m);
    Py_CLEAR(st->error);
    return 0;
}

static PyModuleDef_Slot spam_slots[] = {
    {Py_mod_exec, spam_exec},
    {Py_mod_multiple_interpreters, Py_MOD_PER_INTERPRETER_GIL_SUPPORTED},
    {Py_mod_gil, Py_MOD_GIL_NOT_USED},
    {0, NULL}
};

static struct PyModuleDef spam_def = {
    .m_base = PyModuleDef_HEAD_INIT,
    .m_name = "spam",
    .m_size = sizeof(spam_state),
    .m_methods = spam_methods,
    .m_slots = spam_slots,
    .m_traverse = spam_traverse,
    .m_clear = spam_clear,
};

PyMODINIT_FUNC PyInit_spam(void) {
    return PyModuleDef_Init(&spam_def);
}
