

export interface Ctx {
    provide(name: string, value: unknown): void
    get<T = unknown>(name: string): T
    has(name: string): boolean
}

export interface PluginEntry {
    id: string
    name: string
    inject?: string[]
    config?: unknown
}

export type Plugin = (ctx: Ctx, config: unknown) => void | (() => void) | Promise<void | (() => void)>

export async function compose(
    plugins: PluginEntry[],
    load: (name: string) => Promise<Plugin>
): Promise<Ctx> {
    const services = new Map<string, unknown>()

    const ctx : Ctx = {
        provide(name, value) {
            if (services.has(name)) throw new Error(`${name}插件已经存在`)
            services.set(name, value)
        },
        get<T>(name: string): T {
            if (!services.has(name)) throw new Error(`未找到${name}插件`)
            return services.get(name) as T
        },
        has(name) {
            return services.has(name)
        }
    }

    let pending = [...plugins]

    let progressed = true
    const installed: Array<(() => void) | void>= []

    while (pending.length > 0 && progressed)
    {
        progressed = false

        for (let i = 0; i < pending.length; i++)
        {
            const need = pending[i].inject ?? []
            if (!need.every((n) => ctx.has(n))) continue

            progressed = true
            console.log(`${pending[i].id}`)
            const plugin = await load(pending[i].name)
            const dispose = await plugin(ctx, pending[i].config)
            installed.push(dispose)
            pending.splice(i, 1)
            i--
        }
    }

    if (pending.length > 0)
    {
        const lines: string[] = []
        lines.push(`装配失败: ${pending.length} 个插件无法启动:`)
        lines.push('')
        for (const entry of pending)
        {
            const need = entry.inject ?? []
            const missing = need.filter(n => !ctx.has(n))
            const keys = entry.config && typeof entry.config === 'object'
                ? Object.keys(entry.config).join(', ')
                : '-'
            if (missing.length > 0)
                lines.push(`${entry.id} 缺少: ${missing.join(', ')}         (config: ${keys})`)
        }
        if (lines.length > 0) {
            for (let i = installed.length - 1; i >= 0; i--) 
            {
                const dispose = installed[i]
                if (typeof dispose === 'function') await dispose()
            }
            lines.push('')
            throw new Error(`${lines.join('\n')}`)
        }
    }
    
    console.log(`装配完成: ${plugins.length} 个插件, 服务: ${[...services.keys()].join(', ')}`)

    return ctx
}