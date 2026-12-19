export {}

declare module 'vue' {
  interface ComponentCustomProperties { $myGlobal: string }
}
