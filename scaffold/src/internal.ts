// `@dor-tools/scaffold/internal`: what `@dor-tools/suite` and Dormouse share
// with the scaffold. Outside the version's promise: any release may change it.
// It also runs in a browser, so nothing it reaches imports a `node:` module.
export { CONTROLS, isUncOrDevicePath, mediaType, parseJsonBody, responseHeaders } from './http.js';
