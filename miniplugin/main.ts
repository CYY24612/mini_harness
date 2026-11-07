import { readFile } from 'node:fs/promises'
import { compose, type PluginEntry, type Ctx, type Plugin } from "./container.ts";

const fileUrl = new URL('./profiles/repl.json', import.meta.url)
const rows = JSON.parse(await readFile(fileUrl, 'utf8')) as PluginEntry[]

async function load(name: string): Promise<Plugin> {
    const url = new URL(`./plugins/${name}.ts`, import.meta.url)
    const mod = await import(url.href)
    return mod.default
}

const ctx = await compose(rows, load)