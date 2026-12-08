// Basic Settings. The Email Templates, SMS Templates and Lead Score tabs were
// removed: they showed hardcoded rows and saved nothing. Real email/SMS/WhatsApp
// templates live at /advancedsettings/templates.
import React from "react";
import { Box, Link } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import AssignmentRules from "../../components/AssignmentRules/AssignmentRules";
import "./Settings.css";

const Settings = () => (
  <Box className="page-container-Settings">
    <Box sx={{ mb: 2, fontSize: 13 }}>
      Looking for email, SMS or WhatsApp templates?{" "}
      <Link component={RouterLink} to="/advancedsettings/templates">
        Open Template Settings
      </Link>
    </Box>
    <AssignmentRules />
  </Box>
);

export default Settings;
