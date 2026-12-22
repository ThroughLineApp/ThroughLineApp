export default function ReceiptList({ receipts, emptyLabel = "No sourced receipts are on file yet." }) {
  if (!receipts || receipts.length === 0) {
    return <div style={{ fontSize: 13, color: "#a89d88", lineHeight: 1.45 }}>{emptyLabel}</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {receipts.map((receipt) => (
        <div
          key={receipt.id || `${receipt.url}-${receipt.label}`}
          style={{
            display: "grid",
            gridTemplateColumns: receipt.subject_response ? "1fr 1fr" : "1fr",
            gap: 10,
          }}
          className="tl-receipt-pair"
        >
          <div style={{ fontSize: 13, lineHeight: 1.45, color: "#a89d88" }}>
            <strong style={{ color: "#e8dfc8" }}>{receipt.label}:</strong>{" "}
            {receipt.detail}{" "}
            <a href={receipt.url} target="_blank" rel="noreferrer" style={{ color: "#c9a84c", fontWeight: 600 }}>
              {receipt.outlet} ↗
            </a>
          </div>
          {receipt.subject_response ? (
            <div style={{ fontSize: 13, lineHeight: 1.45, color: "#e8dfc8", background: "rgba(201,168,76,0.08)", border: "1px solid rgba(201,168,76,0.18)", borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontSize: 11, letterSpacing: "0.08em", color: "#a89d88", marginBottom: 4 }}>SUBJECT RESPONSE</div>
              {receipt.subject_response}
              {receipt.subject_response_url ? (
                <>
                  {" "}
                  <a href={receipt.subject_response_url} target="_blank" rel="noreferrer" style={{ color: "#c9a84c", fontWeight: 600 }}>
                    Response source ↗
                  </a>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ))}
      <style>{`
        @media (max-width: 720px) {
          .tl-receipt-pair { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
