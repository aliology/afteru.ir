import {
  ReactNode,
  useEffect,
  useRef,
  useState
} from "react";

type SmoothDetailsPhase = "closed" | "opening" | "open" | "closing";

interface SmoothDetailsProps {
  id?: string;
  className: string;
  summaryClassName: string;
  panelClassName: string;
  summary: ReactNode;
  children: ReactNode;
  durationMs?: number;
}

export function SmoothDetails({
  id,
  className,
  summaryClassName,
  panelClassName,
  summary,
  children,
  durationMs = 320
}: SmoothDetailsProps) {
  const detailsRef = useRef<HTMLDetailsElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<SmoothDetailsPhase>("closed");

  const isRenderedOpen = phase !== "closed";

  function clearPendingTimeout() {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }

  function openDetails() {
    const detailsNode = detailsRef.current;
    const panelNode = panelRef.current;
    if (!detailsNode || !panelNode || phase === "open" || phase === "opening") {
      return;
    }

    clearPendingTimeout();
    detailsNode.open = true;
    setPhase("opening");
    panelNode.style.height = "0px";

    window.requestAnimationFrame(() => {
      panelNode.style.height = `${panelNode.scrollHeight}px`;
      timeoutRef.current = window.setTimeout(() => {
        panelNode.style.height = "auto";
        setPhase("open");
      }, durationMs);
    });
  }

  function closeDetails() {
    const panelNode = panelRef.current;
    if (!panelNode || phase === "closed" || phase === "closing") {
      return;
    }

    clearPendingTimeout();
    panelNode.style.height = `${panelNode.scrollHeight}px`;
    setPhase("closing");

    window.requestAnimationFrame(() => {
      panelNode.style.height = "0px";
      timeoutRef.current = window.setTimeout(() => {
        if (detailsRef.current) {
          detailsRef.current.open = false;
        }
        panelNode.style.height = "";
        setPhase("closed");
      }, durationMs);
    });
  }

  useEffect(() => {
    const detailsNode = detailsRef.current;
    if (!detailsNode) {
      return undefined;
    }

    const handleOpenRequest = () => {
      openDetails();
    };

    detailsNode.addEventListener("smooth-details-open", handleOpenRequest);
    return () => {
      detailsNode.removeEventListener("smooth-details-open", handleOpenRequest);
    };
  });

  useEffect(() => () => {
    clearPendingTimeout();
  }, []);

  return (
    <details
      id={id}
      ref={detailsRef}
      className={`${className}${phase === "opening" ? " is-opening" : ""}${phase === "open" ? " is-open" : ""}${phase === "closing" ? " is-closing" : ""}`}
      open={isRenderedOpen}
    >
      <summary
        className={summaryClassName}
        aria-expanded={phase === "open" || phase === "opening"}
        onClick={(event) => {
          event.preventDefault();
          if (phase === "open" || phase === "opening") {
            closeDetails();
          } else {
            openDetails();
          }
        }}
      >
        {summary}
      </summary>
      <div ref={panelRef} className={panelClassName}>
        {children}
      </div>
    </details>
  );
}
