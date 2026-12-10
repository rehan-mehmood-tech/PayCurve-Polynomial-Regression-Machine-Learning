import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Streamlit, type RenderData } from "streamlit-component-lib";
import type {
  Analytics, AnalyticsFilters, Bootstrap, CareerScenarios, Roles,
  SalaryPredictionRequest, SalaryPredictionResponse,
} from "./types";

type Actions = {
  bootstrap: [Record<string, never>, Bootstrap];
  predict: [SalaryPredictionRequest, SalaryPredictionResponse];
  growth: [SalaryPredictionRequest, CareerScenarios];
  analytics: [AnalyticsFilters, Analytics];
  roles: [AnalyticsFilters & { compare: string[] }, Roles];
};

type Response = { id: string; data?: unknown; error?: string; unavailable?: boolean };
type Pending = {
  id: string;
  action: keyof Actions;
  payload: object;
  complete: (response: Response) => void;
  timeout?: number;
};

class BridgeError extends Error {
  constructor(message: string, readonly unavailable = false) {
    super(message);
  }
}

let ready = false;
let sequence = 0;
let inFlight: Pending | undefined;
const queue: Pending[] = [];
const instance = Array.from(crypto.getRandomValues(new Uint32Array(4)), (number) => number.toString(16)).join("-");

function sendNext() {
  if (!ready || inFlight || !queue.length) return;
  const next = queue.shift()!;
  inFlight = next;
  next.timeout = window.setTimeout(() => {
    if (inFlight?.id !== next.id) return;
    inFlight = undefined;
    next.complete({ id: next.id, error: "The backend request timed out. Try again.", unavailable: true });
    sendNext();
  }, 85_000);
  Streamlit.setComponentValue({ id: next.id, action: next.action, payload: next.payload });
}

if (window.parent !== window) {
  Streamlit.events.addEventListener(Streamlit.RENDER_EVENT, (event) => {
    const { args } = (event as CustomEvent<RenderData<{ response?: Response }>>).detail;
    ready = true;
    const response = args.response;
    if (inFlight && response?.id === inFlight.id) {
      const completed = inFlight;
      window.clearTimeout(completed.timeout);
      inFlight = undefined;
      completed.complete(response);
    }
    sendNext();
  });
  Streamlit.setComponentReady();
  Streamlit.setFrameHeight(640);
}

function request<K extends keyof Actions>(action: K, payload: Actions[K][0]): Promise<Actions[K][1]> {
  if (window.parent === window) {
    return Promise.reject(new BridgeError("Open PayCurve through the Streamlit app to connect to FastAPI.", true));
  }
  return new Promise((resolve, reject) => {
    const id = instance + "-" + ++sequence;
    queue.push({
      id, action, payload,
      complete: (response) => {
        if (response.error) reject(new BridgeError(response.error, response.unavailable));
        else resolve(response.data as Actions[K][1]);
      },
    });
    sendNext();
  });
}

type Connection = "connecting" | "connected" | "unavailable";

interface PayCurveContext {
  data: Bootstrap | null;
  connection: Connection;
  message: string;
  retry: () => void;
  call: typeof request;
}

const PayCurve = createContext<PayCurveContext | null>(null);

export function PayCurveProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [message, setMessage] = useState("");
  const refresh = useRef<Promise<void> | null>(null);

  const call: typeof request = useCallback(async (action, payload) => {
    try {
      return await request(action, payload);
    } catch (error) {
      if (error instanceof BridgeError && error.unavailable) {
        setConnection("unavailable");
        setMessage(error.message);
      }
      throw error;
    }
  }, []);

  const retry = useCallback(() => {
    if (refresh.current) return;
    refresh.current = call("bootstrap", {}).then((bootstrap) => {
      setData((current) => {
        // Keep page state through health refreshes when the deployed dataset and model are unchanged.
        return current && JSON.stringify(current) === JSON.stringify(bootstrap) ? current : bootstrap;
      });
      setConnection("connected");
      setMessage("");
    }).catch((error: Error) => {
      setConnection("unavailable");
      setMessage(error.message);
    }).finally(() => { refresh.current = null; });
  }, [call]);

  useEffect(() => {
    retry();
    const timer = window.setInterval(retry, 45_000);
    return () => window.clearInterval(timer);
  }, [retry]);

  return <PayCurve.Provider value={{ data, connection, message, retry, call }}>{children}</PayCurve.Provider>;
}

export function usePayCurve() {
  const context = useContext(PayCurve);
  if (!context) throw new Error("PayCurveProvider is missing.");
  return context;
}
