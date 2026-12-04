/* A single-phase-init extension module: the old PyInit_ style that
   returns a finished module object. CPython refuses to load such a module
   in an isolated subinterpreter. */
#include <Python.h>

static PyObject *hello(PyObject *self, PyObject *args) {
    return PyUnicode_FromString("hello from legacyext");
}

static PyMethodDef methods[] = {
    {"hello", hello, METH_NOARGS, NULL},
    {NULL, NULL, 0, NULL}
};

static struct PyModuleDef moddef = {
    PyModuleDef_HEAD_INIT, "legacyext", NULL, -1, methods
};

PyMODINIT_FUNC PyInit_legacyext(void) {
    return PyModule_Create(&moddef);   /* single-phase: no Py_mod_exec slots */
}
