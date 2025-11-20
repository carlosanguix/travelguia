/// <reference types="node/http" />
/// <reference types="pino-http" />
export declare const logger: import("pino").Logger<never>;
export declare const httpLogger: import("pino-http").HttpLogger<import("http").IncomingMessage, import("http").ServerResponse<import("http").IncomingMessage>, never>;
export declare const hashForLog: (value: string | undefined) => string;
export default logger;
//# sourceMappingURL=logger.d.ts.map