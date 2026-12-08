import React from "react";

// Card wrapper for one group of fields in the Add/Edit Lead form.
// Purely presentational — every field inside keeps its own state wiring.
const LeadFormSection = ({ title, subtitle, icon, action, tone, children }) => (
    <section className={`ale-card${tone ? ` ale-card--${tone}` : ""}`}>
        {(title || action) && (
            <header className="ale-card__head">
                <div className="ale-card__titles">
                    {icon && <span className="ale-card__icon">{icon}</span>}
                    <div>
                        <div className="ale-card__title">{title}</div>
                        {subtitle && <div className="ale-card__subtitle">{subtitle}</div>}
                    </div>
                </div>
                {action && <div className="ale-card__action">{action}</div>}
            </header>
        )}
        <div className="ale-card__body">{children}</div>
    </section>
);

export default LeadFormSection;
