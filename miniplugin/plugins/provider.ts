import type { Plugin } from '../container.ts'

const plugin: Plugin = (ctx, config) => {
    const text = (config as { text?: string } | undefined)?.text ?? 'hello from A'
    ctx.provide('greeting', text)
}

export default plugin
