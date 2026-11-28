import type { Plugin } from '../container.ts'

const plugin: Plugin = (ctx) => {
    const timer = setInterval(() => {}, 60_000) 
    ctx.provide('leak', 'running')

    return () => {
        clearInterval(timer)
        console.log('  [leaky] 定时器已清理')
    }
}

export default plugin
