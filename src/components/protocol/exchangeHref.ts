/** The search parameter of the Exchanges screen that selects one exchange. */
export const SHOW_EXCHANGE_PARAM = "exchange";

export const exchangeHref = (id: string) => `/developer/exchanges?${SHOW_EXCHANGE_PARAM}=${encodeURIComponent(id)}`;
