// lab.app reads lab.lib; it reaches lab.lib.internal only by reflection (Class.forName), so it compiles whatever lab.lib exports
module lab.app {
    requires lab.lib;
}
