[
  {
    "table_name": "attachments",
    "constraint_name": "chk_hotel_attachment_parent",
    "check_clause": "((ticket_id IS NOT NULL) OR (message_id IS NOT NULL))"
  },
  {
    "table_name": "chat_handoff_requests",
    "constraint_name": "chat_handoff_requests_priority_check",
    "check_clause": "((priority)::text = ANY ((ARRAY['low'::character varying, 'normal'::character varying, 'high'::character varying, 'urgent'::character varying])::text[]))"
  },
  {
    "table_name": "chat_handoff_requests",
    "constraint_name": "chat_handoff_requests_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['pending'::character varying, 'accepted'::character varying, 'declined'::character varying, 'expired'::character varying, 'cancelled'::character varying])::text[]))"
  },
  {
    "table_name": "chat_messages",
    "constraint_name": "chat_messages_feedback_check",
    "check_clause": "((feedback)::text = ANY ((ARRAY['positive'::character varying, 'negative'::character varying])::text[]))"
  },
  {
    "table_name": "chat_messages",
    "constraint_name": "chat_messages_role_check",
    "check_clause": "((role)::text = ANY (ARRAY['user'::text, 'assistant'::text, 'system'::text, 'agent'::text]))"
  },
  {
    "table_name": "chat_sessions",
    "constraint_name": "chat_sessions_channel_check",
    "check_clause": "((channel)::text = ANY (ARRAY['web'::text, 'whatsapp'::text, 'telegram'::text, 'sms'::text]))"
  },
  {
    "table_name": "notifications",
    "constraint_name": "notifications_priority_check",
    "check_clause": "((priority)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying, 'urgent'::character varying])::text[]))"
  },
  {
    "table_name": "notifications",
    "constraint_name": "notifications_type_check",
    "check_clause": "((type)::text = ANY (ARRAY['ticket_created'::text, 'ticket_assigned'::text, 'ticket_updated'::text, 'ticket_status_changed'::text, 'message_received'::text, 'sla_breach'::text, 'sla_warning'::text, 'response_sla_breach'::text, 'response_sla_warning'::text, 'resolution_sla_breach'::text, 'resolution_sla_warning'::text, 'resolution_sla_critical'::text, 'extension_requested'::text, 'extension_approved'::text, 'extension_rejected'::text, 'team_assignment'::text, 'priority_changed'::text, 'ticket_escalated'::text, 'escalation_received'::text, 'manager_review_requested'::text, 'escalation_cancelled'::text, 'mention'::text, 'escalation'::text, 'system'::text, 'escalation_approval_required'::text, 'escalation_approved'::text, 'escalation_rejected'::text, 'ticket_auto_assigned'::text, 'transfer_request_received'::text, 'transfer_approved'::text, 'transfer_rejected'::text, 'pending_rejected'::text, 'ticket_reassigned'::text]))"
  },
  {
    "table_name": "pending_escalation_requests",
    "constraint_name": "pending_escalation_requests_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[]))"
  },
  {
    "table_name": "pending_transfer_requests",
    "constraint_name": "pending_transfer_requests_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[]))"
  },
  {
    "table_name": "sla_extension_requests",
    "constraint_name": "sla_extension_requests_extension_type_check",
    "check_clause": "((extension_type)::text = ANY ((ARRAY['response'::character varying, 'resolution'::character varying])::text[]))"
  },
  {
    "table_name": "sla_extension_requests",
    "constraint_name": "sla_extension_requests_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'cancelled'::character varying])::text[]))"
  },
  {
    "table_name": "ticket_categories",
    "constraint_name": "subcategory_requires_priority",
    "check_clause": "((parent_id IS NULL) OR (default_priority_id IS NOT NULL))"
  },
  {
    "table_name": "ticket_settings",
    "constraint_name": "ticket_settings_priority_mode_check",
    "check_clause": "((priority_mode)::text = ANY ((ARRAY['auto'::character varying, 'semi_auto'::character varying, 'manual'::character varying])::text[]))"
  },
  {
    "table_name": "ticket_status_history",
    "constraint_name": "valid_status_transition",
    "check_clause": "((((from_status)::text = 'open'::text) AND ((to_status)::text = ANY ((ARRAY['in_progress'::character varying, 'closed'::character varying])::text[]))) OR (((from_status)::text = 'in_progress'::text) AND ((to_status)::text = ANY ((ARRAY['pending'::character varying, 'solved'::character varying, 'resolved'::character varying, 'closed'::character varying])::text[]))) OR (((from_status)::text = 'pending'::text) AND ((to_status)::text = ANY ((ARRAY['in_progress'::character varying, 'closed'::character varying])::text[]))) OR (((from_status)::text = 'solved'::text) AND ((to_status)::text = ANY ((ARRAY['in_progress'::character varying, 'closed'::character varying])::text[]))) OR (((from_status)::text = 'resolved'::text) AND ((to_status)::text = ANY ((ARRAY['in_progress'::character varying, 'closed'::character varying])::text[]))) OR (((from_status)::text = 'closed'::text) AND ((to_status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying])::text[]))))"
  },
  {
    "table_name": "tickets",
    "constraint_name": "tickets_client_evaluation_check",
    "check_clause": "((client_evaluation)::text = ANY ((ARRAY['accepted'::character varying, 'rejected'::character varying, NULL::character varying])::text[]))"
  },
  {
    "table_name": "tickets",
    "constraint_name": "tickets_client_evaluation_rating_check",
    "check_clause": "((client_evaluation_rating >= 1) AND (client_evaluation_rating <= 5))"
  },
  {
    "table_name": "tickets",
    "constraint_name": "tickets_source_check",
    "check_clause": "((source)::text = ANY (ARRAY['web'::text, 'email'::text, 'api'::text, 'chat'::text, 'phone'::text, 'whatsapp'::text]))"
  },
  {
    "table_name": "tickets",
    "constraint_name": "tickets_status_check",
    "check_clause": "((status)::text = ANY (ARRAY[('open'::character varying)::text, ('in_progress'::character varying)::text, ('pending'::character varying)::text, ('resolved'::character varying)::text, ('solved'::character varying)::text, ('closed'::character varying)::text]))"
  },
  {
    "table_name": "users",
    "constraint_name": "users_role_check",
    "check_clause": "((role)::text = ANY ((ARRAY['system_admin'::character varying, 'support_manager'::character varying, 'support_agent'::character varying, 'customer'::character varying])::text[]))"
  },
  {
    "table_name": "whatsapp_contacts",
    "constraint_name": "whatsapp_contacts_auth_status_check",
    "check_clause": "((auth_status)::text = ANY ((ARRAY['unauthenticated'::character varying, 'pending_verification'::character varying, 'authenticated'::character varying, 'blocked'::character varying])::text[]))"
  },
  {
    "table_name": "whatsapp_message_queue",
    "constraint_name": "whatsapp_message_queue_message_type_check",
    "check_clause": "((message_type)::text = ANY ((ARRAY['text'::character varying, 'template'::character varying, 'status_notification'::character varying])::text[]))"
  },
  {
    "table_name": "whatsapp_message_queue",
    "constraint_name": "whatsapp_message_queue_status_check",
    "check_clause": "((status)::text = ANY ((ARRAY['pending'::character varying, 'sending'::character varying, 'sent'::character varying, 'delivered'::character varying, 'read'::character varying, 'failed'::character varying])::text[]))"
  },
  {
    "table_name": "widget_config",
    "constraint_name": "widget_config_position_check",
    "check_clause": "((\"position\")::text = ANY ((ARRAY['bottom-right'::character varying, 'bottom-left'::character varying])::text[]))"
  }
]