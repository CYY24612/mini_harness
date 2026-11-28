import { readFile } from 'node:fs/promises'
import { compose, type PluginEntry, type Plugin } from "./container.ts";

const fileUrl = new URL('./profiles/repl.json', import.meta.url)
const rows = JSON.parse(await readFile(fileUrl, 'utf8')) as PluginEntry[]

async function load(name: string): Promise<Plugin> {
    const url = new URL(`./plugins/${name}.ts`, import.meta.url)
    const mod = await import(url.href)
    return mod.default
}

try {
    const ctx = await compose(rows, load)
} catch (err) {
    console.log(err instanceof Error ? err.message : String(err))
    console.log('残留资源: ', process.getActiveResourcesInfo().filter(r => r !== 'TTYWrap'))
    process.exitCode = 1
}

