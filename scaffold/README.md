# @dor-tools/scaffold

Helpers for building a Dor Tool on [`@dor-tools/api`](../api/README.md): the client that sends the Tool's messages to its host, the loopback server that serves a Tool's page under a capability URL, the relay that answers the host's save request through that page, and the page's view of the host's theme. MIT-licensed, depending only on `@dor-tools/api` and Node built-ins. It is at 0.x, and its API may change before 1.0.

- `@dor-tools/scaffold/server` (Node): `toolHost`, `startToolServer`, `announceTool`, the request body readers, file and path helpers, `saveFileOperations`, and `localRealpath`.
- `@dor-tools/scaffold/shared` (Node or a browser): `HttpError`, `responseHeaders`, `pathSegments`, `escapeHtml`, `toolTitle`, and the save relay, `savePages`, with its routes and `pageId`.
- `@dor-tools/scaffold/page` (a browser): `pageTheme` and `subscribeTheme`.

A complete Tool, which serves one page, tells its host, and prints its title:

```js
import { announceTool, reply, startToolServer } from '@dor-tools/scaffold/server';
import { HttpError } from '@dor-tools/scaffold/shared';

const tool = await startToolServer({
  csp: "default-src 'none'",
  unavailable: 'Page unavailable',
  route: async (req, res, prefix) => {
    if (req.url !== prefix) throw new HttpError(404);
    reply(res, 200, '<h1>Hello</h1>', 'text/html; charset=utf-8');
  },
});
process.stdout.write(await announceTool({ ...tool, path: tool.prefix }, 'Hello'));
```

`toolHost()` reads the host's channel from the environment and gives one call per message, `serve`, `state`, `open`, and `dehydrate`, each resolving false when there is no host or it refused; `announceTool` sends `serve` with it, and on Ctrl+C sends the `dehydrate` state its option answers and waits for the host before it stops the server.

Every request needs the capability prefix, a loopback `Host`, and no foreign `Origin`, or it is answered 403 before `route` sees it. The package's rules are in Dormouse's [`docs/specs/dor-tools-scaffold.md`](https://github.com/diffplug/dormouse/blob/main/docs/specs/dor-tools-scaffold.md).
