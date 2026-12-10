declare module "better-sqlite3" {
  interface Statement {
    get(...parameters: unknown[]): unknown;
  }

  class Database {
    constructor(filename: string);
    pragma(source: string, options?: { simple?: boolean }): unknown;
    exec(source: string): this;
    prepare(source: string): Statement;
    close(): void;
  }

  export default Database;
}
