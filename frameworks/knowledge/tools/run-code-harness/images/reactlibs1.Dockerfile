# Probe image for runtime reactlibs1 (frameworks/knowledge/research-agent.design.md §3.6): the React libraries of the
# knowledge/react/ worked examples, next to next 16.5.2, react 19.3.1 and react-dom 19.3.1. It extends the next16 image,
# so build that first. Built once with network access:
#   docker build -t kb-probe-reactlibs1:1.0.0 - < reactlibs1.Dockerfile
# Compiler: @babel/core 8.1.8, @babel/plugin-syntax-jsx 8.1.5, babel-plugin-react-compiler 1.0.0, eslint 10.17.0 and
# eslint-plugin-react-hooks 7.1.1. Data: @tanstack/react-query 5.108.9, @reduxjs/toolkit 2.16.0. Primitives:
# @base-ui/react 1.9.0, react-aria-components 1.23.0. Styling: @mui/material and @mui/material-nextjs 9.6.0 with
# @emotion/react 11.14.0, @emotion/styled 11.14.1 and @emotion/cache 11.14.0; @mantine/core and @mantine/hooks 9.9.1.
# /node_modules links to the packages, so a probe requires them by name; probes then run in it with --network none.
FROM kb-probe-next16:16.5.2
RUN npm install --no-fund --no-audit --save-exact @babel/core@8.1.8 @babel/plugin-syntax-jsx@8.1.5 \
    babel-plugin-react-compiler@1.0.0 eslint@10.17.0 eslint-plugin-react-hooks@7.1.1 @tanstack/react-query@5.108.9 \
    @reduxjs/toolkit@2.16.0 @base-ui/react@1.9.0 react-aria-components@1.23.0 @mui/material@9.6.0 \
    @mui/material-nextjs@9.6.0 @emotion/react@11.14.0 @emotion/styled@11.14.1 @emotion/cache@11.14.0 \
    @mantine/core@9.9.1 @mantine/hooks@9.9.1 \
 && node -e "for (const p of ['next','react','babel-plugin-react-compiler','eslint-plugin-react-hooks','@tanstack/react-query','@reduxjs/toolkit','@base-ui/react','react-aria-components','@mui/material','@mantine/core']) console.log(p, require('./node_modules/' + p + '/package.json').version)"
RUN ln -s /opt/kb/node_modules /node_modules
