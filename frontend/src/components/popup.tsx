import React, { useState, useEffect } from "react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { nightOwl } from "react-syntax-highlighter/dist/esm/styles/prism";
import { FaRegCopy } from "react-icons/fa";
import { IoClose } from "react-icons/io5";
import { IoMdCheckmarkCircleOutline } from "react-icons/io";

interface PopupProps {
  onClose: () => void;
  codeFileName: string;
  explanationFileName: string;
}

const Popup: React.FC<PopupProps> = ({
  onClose,
  codeFileName,
  explanationFileName,
}) => {
  const [activeTab, setActiveTab] = useState<"Explanation" | "Code">("Explanation");
  const [data, setData] = useState<string>("");
  const [explanationHtml, setExplanationHtml] = useState<string>("");
  const [loadError, setLoadError] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const codeStyle = {
    margin: 0,
    borderRadius: "8px",
    border: "1px solid #3d3a39",
    backgroundColor: "#141414",
    fontSize: "13px",
    padding: "16px",
  };

  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        setLoadError("");
        const [codeResponse, explanationResponse] = await Promise.all([
          fetch(encodeURI("/" + codeFileName)),
          fetch(encodeURI("/" + explanationFileName)),
        ]);
        if (!codeResponse.ok || !explanationResponse.ok) {
          throw new Error("Could not load reference content. Make sure the dev server is running.");
        }
        const [sourceCode, explanationText] = await Promise.all([
          codeResponse.text(),
          explanationResponse.text(),
        ]);
        if (!cancelled) {
          setData(sourceCode);
          setExplanationHtml(explanationText);
        }
      } catch (error) {
        console.error("Error fetching the text file:", error);
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Could not load reference content."
          );
        }
      }
    };
    void fetchData();
    return () => {
      cancelled = true;
    };
  }, [codeFileName, explanationFileName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(data);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div
      className="popup-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="popup"
        role="dialog"
        aria-modal="true"
        aria-label="Explanation and code"
      >
        <div className="popup-head">
          <div className="popup-title-wrap">
            <span className="popup-eyebrow">Reference</span>
            <h2 className="popup-title">Explanation &amp; code</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="popup-close"
            aria-label="Close popup"
          >
            <IoClose size={18} />
          </button>
        </div>

        <div className="popup-tabs" role="tablist">
          {(["Explanation", "Code"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              className={`popup-tab ${activeTab === tab ? "active" : ""}`}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="popup-body">
          {loadError && (
            <div className="alert" role="alert">
              {loadError}
            </div>
          )}
          {!loadError && activeTab === "Explanation" && (
            <div
              className="prose"
              dangerouslySetInnerHTML={{ __html: explanationHtml }}
            />
          )}
          {!loadError && activeTab === "Code" && (
            <div className="popup-code-wrap">
              <button
                type="button"
                onClick={copyToClipboard}
                className={`copy-btn ${copied ? "copied" : ""}`}
                aria-label="Copy code"
              >
                {copied ? (
                  <>
                    <IoMdCheckmarkCircleOutline size={14} /> Copied
                  </>
                ) : (
                  <>
                    <FaRegCopy size={12} /> Copy
                  </>
                )}
              </button>
              <SyntaxHighlighter
                language="python"
                style={nightOwl}
                showLineNumbers
                customStyle={codeStyle}
              >
                {data}
              </SyntaxHighlighter>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Popup;
