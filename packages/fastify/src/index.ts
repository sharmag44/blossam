export interface FastifyExecutor {
  execute<T>(fn: () => Promise<T> | T): Promise<T>;
}

export interface FastifyInstanceLike {
  decorate(name: string, value: unknown): void;
}

export async function blossamFastifyPlugin(
  instance: FastifyInstanceLike,
  options: { readonly executor: FastifyExecutor; readonly name?: string }
): Promise<void> {
  instance.decorate(options.name ?? 'blossam', options.executor);
}
