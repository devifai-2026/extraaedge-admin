import React, { useState } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    Alert,
    Box,
    Typography,
} from "@mui/material";
import EventBusyIcon from "@mui/icons-material/EventBusy";

// Shown when a stage change would close follow-ups that are still in the
// future. Moving the lead off its stage marks that stage's open follow-ups
// done (server-side, POST /leads/:id/stage), so the user confirms and gives
// a reason, which is stored as each row's completion_reason.
//
// Props:
//   open, items: [{ key, when: Date, comment, label }]
//   fromStage, toStage: stage names for the copy
//   onCancel(), onConfirm(reason)
const fmt = (d) => d.toLocaleString(undefined, {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

const CloseFollowupsDialog = ({ open, items, fromStage, toStage, onCancel, onConfirm }) => {
    if (!open) return null;
    return <Inner items={items} fromStage={fromStage} toStage={toStage} onCancel={onCancel} onConfirm={onConfirm} />;
};

const Inner = ({ items, fromStage, toStage, onCancel, onConfirm }) => {
    const [reason, setReason] = useState("");
    const [touched, setTouched] = useState(false);
    const trimmed = reason.trim();
    const invalid = trimmed.length < 3;
    const n = items.length;

    return (
        <Dialog open onClose={onCancel} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: 3 } } }}>
            <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1.5, fontWeight: 700 }}>
                <EventBusyIcon color="warning" />
                Close {n} upcoming follow-up{n > 1 ? "s" : ""}?
            </DialogTitle>
            <DialogContent dividers>
                <Alert severity="warning" sx={{ mb: 2 }}>
                    Moving this lead from <b>{fromStage || "its current stage"}</b> to <b>{toStage || "the new stage"}</b> marks
                    {n > 1 ? " these follow-ups" : " this follow-up"} as done, even though {n > 1 ? "they are" : "it is"} scheduled in the future.
                </Alert>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1, mb: 2 }}>
                    {items.map((it) => (
                        <Box
                            key={it.key}
                            sx={{
                                p: 1.5, borderRadius: 2, border: "1px solid", borderColor: "divider",
                                bgcolor: "grey.50", display: "flex", flexDirection: "column", gap: 0.25,
                            }}
                        >
                            <Typography variant="caption" color="text.secondary">{it.label}</Typography>
                            <Typography variant="body2" fontWeight={600}>{fmt(it.when)}</Typography>
                            {it.comment && <Typography variant="body2" color="text.secondary">{it.comment}</Typography>}
                        </Box>
                    ))}
                </Box>
                <TextField
                    autoFocus
                    required
                    fullWidth
                    multiline
                    minRows={2}
                    label="Reason for closing"
                    placeholder="e.g. Student paid the fee early, follow-up no longer needed"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    onBlur={() => setTouched(true)}
                    error={touched && invalid}
                    helperText={touched && invalid ? "Please enter a reason (at least 3 characters)." : "Saved on each closed follow-up."}
                    slotProps={{ htmlInput: { maxLength: 500 } }}
                />
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
                <Button onClick={onCancel}>Go back</Button>
                <Button
                    variant="contained"
                    color="warning"
                    disabled={invalid}
                    onClick={() => onConfirm(trimmed)}
                >
                    Close follow-up{n > 1 ? "s" : ""} & continue
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default CloseFollowupsDialog;
