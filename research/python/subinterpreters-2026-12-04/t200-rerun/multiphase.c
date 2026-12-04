/* A multi-phase-init extension module (PyModuleDef_Init + Py_mod_exec,
   m_size = 0, no global state). Compiled three times by run.sh:
     -DMODNAME=mp_noslot                                   no Py_mod_multiple_interpreters slot (T-200 item 4)
     -DMODNAME=mp_supported -DMULTI=Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED
     -DMODNAME=mp_pergil    -DMULTI=Py_MOD_PER_INTERPRETER_GIL_SUPPORTED */
#include <Python.h>

#define STR2(x) #x
#define STR(x) STR2(x)
#define CAT2(a, b) a##b
#define CAT(a, b) CAT2(a, b)

static PyObject *hello(PyObject *self, PyObject *args) {
    return PyUnicode_FromString("hello from " STR(MODNAME));
}

static int exec_mod(PyObject *m) {
    return PyModule_AddStringConstant(m, "slot", STR(MULTI_LABEL));
}

static PyMethodDef methods[] = {
    {"hello", hello, METH_NOARGS, NULL},
    {NULL, NULL, 0, NULL}
};

static PyModuleDef_Slot slots[] = {
    {Py_mod_exec, exec_mod},
#ifdef MULTI
    {Py_mod_multiple_interpreters, MULTI},
#endif
    {0, NULL}
};

static struct PyModuleDef moddef = {
    PyModuleDef_HEAD_INIT, STR(MODNAME), NULL, 0, methods, slots
};

PyMODINIT_FUNC CAT(PyInit_, MODNAME)(void) {
    return PyModuleDef_Init(&moddef);   /* multi-phase: the import system runs the slots */
}
