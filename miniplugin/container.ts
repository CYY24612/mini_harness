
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

export type Plugin = (ctx: Ctx, config: unknown) => void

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
            plugin(ctx, pending[i].config)
            pending.splice(i, 1)
            i--
        }
    }

    if (pending.length > 0)
    {
        for (let i = 0; i < pending.length; i++)
        {
            const need = pending[i].inject ?? []
            for (const name of need) {
                if (!ctx.has(name)) throw new Error(`${pending[i].id} 缺失依赖 ${name}`)
            }
        }
    }
    

    return ctx
}