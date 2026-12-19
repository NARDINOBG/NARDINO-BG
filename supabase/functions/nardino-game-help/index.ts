import { buildHelpHandler } from './handler.mjs';
Deno.serve(buildHelpHandler((name: string) => Deno.env.get(name)));
