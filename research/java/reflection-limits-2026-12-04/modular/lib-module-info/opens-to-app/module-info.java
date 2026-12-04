// lab.lib: the package is opened to lab.app only (qualified opens)
module lab.lib {
    opens lab.lib.internal to lab.app;
}
