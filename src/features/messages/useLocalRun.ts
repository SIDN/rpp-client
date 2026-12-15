import { useRef, useState } from "react";

/**
 * A run of work that sends nothing to a server, such as a bulk read of synthesized messages: there is no exchange or
 * response metadata to show, so it does not go through `useOperation`.
 */
export function useLocalRun<Variables, Result>(action: (variables: Variables, signal: AbortSignal) => Promise<Result>) {
  const [state, setState] = useState<{ pending: boolean; result: Result | undefined }>({ pending: false, result: undefined });
  const controller = useRef<AbortController>(undefined);
  return {
    pending: state.pending,
    result: state.result,
    start(variables: Variables) {
      if (state.pending) return;
      const current = new AbortController();
      controller.current = current;
      setState({ pending: true, result: undefined });
      action(variables, current.signal).then(
        (result) => setState({ pending: false, result }),
        () => setState({ pending: false, result: undefined }),
      );
    },
    cancel: () => controller.current?.abort(),
  };
}
