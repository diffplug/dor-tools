# @dor-tools/scaffold

Helpers for building a Dor Tool on [`@dor-tools/api`](../api/README.md): the loopback server that serves a Tool's page under a capability URL, the relay that answers the host's save request through that page, and the page's view of the host's theme. MIT-licensed, depending only on `@dor-tools/api` and Node built-ins. It follows [semantic versioning](https://semver.org), except for the two entry points marked below; [CHANGELOG.md](../CHANGELOG.md) covers it and `suite`, which share one version.

- `@dor-tools/scaffold/server` (Node): `startToolServer`, `announceTool`, `tellHost`, `reply`, the request body readers, and the file and path helpers: `openRegularFile`, `isInsideRoot`, `resolveInside`, and `localRealpath` with its `NonLocalPathError`.
- `@dor-tools/scaffold/shared` (Node or a browser): `HttpError`, `pathSegments`, `escapeHtml`, `toolAnnouncement`, and the save relay, `savePages`, with its routes and `pageId`.
- `@dor-tools/scaffold/page` (a browser): `pageTheme` and `subscribeTheme`. **Unstable:** [the protocol does not cover a page's theme yet](../PROTOCOL.md#not-in-10), so any release may change this entry point.
- `@dor-tools/scaffold/internal`: what `suite` and Dormouse share with it. **Not for a Tool:** any release may change it.

A complete Tool, which serves one page and announces it to the host:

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
announceTool({ ...tool, path: tool.prefix }, 'Hello');
```

`tellHost(key => …)` writes any other message, such as `stateSequence({ dirty }, key)`, to the Tool's terminal under the run's key from `DOR_TOOL_KEY`; outside a host it writes nothing. Importing the module takes `DOR_TOOL_KEY` out of `process.env`, so a program the Tool starts never inherits the key.

Every request needs the capability prefix, a loopback `Host`, and no foreign `Origin`, or it is answered 403 before `route` sees it. The package's rules are in Dormouse's [`docs/specs/dor-tools-scaffold.md`](https://github.com/diffplug/dormouse/blob/main/docs/specs/dor-tools-scaffold.md).
