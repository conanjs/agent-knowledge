/* The 3.15 export hook (PEP 793): no PyInit_ function and no PyModuleDef.
   PyModExport_spam315 returns a static array of PySlot entries that
   describes the whole module. */
#define PY_SSIZE_T_CLEAN
#include <Python.h>

static PyObject *spam315_add(PyObject *module, PyObject *args) {
    long a, b;
    if (!PyArg_ParseTuple(args, "ll", &a, &b))
        return NULL;
    return PyLong_FromLong(a + b);
}

static PyMethodDef spam315_methods[] = {
    {"add", spam315_add, METH_VARARGS, "add(a, b) -> int"},
    {NULL, NULL, 0, NULL}
};

static int spam315_exec(PyObject *m) {
    return PyModule_AddStringConstant(m, "build", "PyModExport hook");
}

PyABIInfo_VAR(abi_info);

static PySlot spam315_slots[] = {
    PySlot_STATIC_DATA(Py_mod_abi, &abi_info),
    PySlot_STATIC_DATA(Py_mod_name, "spam315"),
    PySlot_STATIC_DATA(Py_mod_doc, "Module defined by the PyModExport hook."),
    PySlot_STATIC_DATA(Py_mod_methods, spam315_methods),
    PySlot_FUNC(Py_mod_exec, spam315_exec),
    PySlot_DATA(Py_mod_multiple_interpreters, Py_MOD_PER_INTERPRETER_GIL_SUPPORTED),
    PySlot_DATA(Py_mod_gil, Py_MOD_GIL_NOT_USED),
    PySlot_END
};

PyMODEXPORT_FUNC PyModExport_spam315(void) {
    return spam315_slots;
}
