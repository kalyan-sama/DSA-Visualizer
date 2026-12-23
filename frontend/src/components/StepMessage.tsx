import React from "react";

// Renders a step message and styles the values inside it:
// arrays like [5, 2, 9], quoted text like "apple", and plain numbers.
const TOKEN_PATTERN = /(\[[^\]]*\]|"[^"]*"|\d+)/g;

const StepMessage: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(TOKEN_PATTERN);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("[") && part.endsWith("]")) {
          return (
            <span key={index} className="msg-array">
              {part}
            </span>
          );
        }
        if (part.startsWith('"') && part.endsWith('"')) {
          return (
            <span key={index} className="msg-value">
              {part}
            </span>
          );
        }
        if (/^\d+$/.test(part)) {
          return (
            <span key={index} className="msg-num">
              {part}
            </span>
          );
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
};

export default StepMessage;
