import type { Plugin } from '../container.ts'

const plugin: Plugin = (ctx) => {
    console.log(ctx.get("greeting"))  
}
export default plugin
