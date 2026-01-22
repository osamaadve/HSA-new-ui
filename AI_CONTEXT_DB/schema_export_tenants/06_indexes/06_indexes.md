[
  {
    "tablename": "attachments",
    "indexname": "attachments_pkey",
    "indexdef": "CREATE UNIQUE INDEX attachments_pkey ON tenant_nojomarwa.attachments USING btree (id)"
  },
  {
    "tablename": "business_settings",
    "indexname": "business_settings_pkey",
    "indexdef": "CREATE UNIQUE INDEX business_settings_pkey ON tenant_nojomarwa.business_settings USING btree (id)"
  },
  {
    "tablename": "business_settings",
    "indexname": "idx_nojomarwa_business_settings_singleton",
    "indexdef": "CREATE UNIQUE INDEX idx_nojomarwa_business_settings_singleton ON tenant_nojomarwa.business_settings USING btree ((true))"
  },
  {
    "tablename": "chat_attachments",
    "indexname": "chat_attachments_pkey",
    "indexdef": "CREATE UNIQUE INDEX chat_attachments_pkey ON tenant_nojomarwa.chat_attachments USING btree (id)"
  },
  {
    "tablename": "chat_handoff_requests",
    "indexname": "chat_handoff_requests_pkey",
    "indexdef": "CREATE UNIQUE INDEX chat_handoff_requests_pkey ON tenant_nojomarwa.chat_handoff_requests USING btree (id)"
  },
  {
    "tablename": "chat_handoff_requests",
    "indexname": "idx_nojomarwa_hr_status",
    "indexdef": "CREATE INDEX idx_nojomarwa_hr_status ON tenant_nojomarwa.chat_handoff_requests USING btree (status)"
  },
  {
    "tablename": "chat_messages",
    "indexname": "chat_messages_pkey",
    "indexdef": "CREATE UNIQUE INDEX chat_messages_pkey ON tenant_nojomarwa.chat_messages USING btree (id)"
  },
  {
    "tablename": "chat_messages",
    "indexname": "idx_nojomarwa_cm_feedback",
    "indexdef": "CREATE INDEX idx_nojomarwa_cm_feedback ON tenant_nojomarwa.chat_messages USING btree (feedback) WHERE (feedback IS NOT NULL)"
  },
  {
    "tablename": "chat_messages",
    "indexname": "idx_nojomarwa_cm_session",
    "indexdef": "CREATE INDEX idx_nojomarwa_cm_session ON tenant_nojomarwa.chat_messages USING btree (session_id)"
  },
  {
    "tablename": "chat_sessions",
    "indexname": "chat_sessions_pkey",
    "indexdef": "CREATE UNIQUE INDEX chat_sessions_pkey ON tenant_nojomarwa.chat_sessions USING btree (id)"
  },
  {
    "tablename": "chat_sessions",
    "indexname": "idx_nojomarwa_cs_user",
    "indexdef": "CREATE INDEX idx_nojomarwa_cs_user ON tenant_nojomarwa.chat_sessions USING btree (user_id)"
  },
  {
    "tablename": "global_escalation_settings",
    "indexname": "global_escalation_settings_pkey",
    "indexdef": "CREATE UNIQUE INDEX global_escalation_settings_pkey ON tenant_nojomarwa.global_escalation_settings USING btree (id)"
  },
  {
    "tablename": "global_escalation_settings",
    "indexname": "idx_tenant_nojomarwa_global_escalation_settings_singleton",
    "indexdef": "CREATE UNIQUE INDEX idx_tenant_nojomarwa_global_escalation_settings_singleton ON tenant_nojomarwa.global_escalation_settings USING btree ((true))"
  },
  {
    "tablename": "knowledge_articles",
    "indexname": "knowledge_articles_pkey",
    "indexdef": "CREATE UNIQUE INDEX knowledge_articles_pkey ON tenant_nojomarwa.knowledge_articles USING btree (id)"
  },
  {
    "tablename": "knowledge_embeddings",
    "indexname": "idx_nojomarwa_ke_article",
    "indexdef": "CREATE INDEX idx_nojomarwa_ke_article ON tenant_nojomarwa.knowledge_embeddings USING btree (article_id)"
  },
  {
    "tablename": "knowledge_embeddings",
    "indexname": "idx_nojomarwa_ke_vector",
    "indexdef": "CREATE INDEX idx_nojomarwa_ke_vector ON tenant_nojomarwa.knowledge_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists='100')"
  },
  {
    "tablename": "knowledge_embeddings",
    "indexname": "knowledge_embeddings_pkey",
    "indexdef": "CREATE UNIQUE INDEX knowledge_embeddings_pkey ON tenant_nojomarwa.knowledge_embeddings USING btree (id)"
  },
  {
    "tablename": "messaging_channels",
    "indexname": "messaging_channels_pkey",
    "indexdef": "CREATE UNIQUE INDEX messaging_channels_pkey ON tenant_nojomarwa.messaging_channels USING btree (id)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_created_at",
    "indexdef": "CREATE INDEX idx_notifications_created_at ON tenant_nojomarwa.notifications USING btree (created_at DESC)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_is_read",
    "indexdef": "CREATE INDEX idx_notifications_is_read ON tenant_nojomarwa.notifications USING btree (is_read) WHERE (is_read = false)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_priority",
    "indexdef": "CREATE INDEX idx_notifications_priority ON tenant_nojomarwa.notifications USING btree (priority)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_type",
    "indexdef": "CREATE INDEX idx_notifications_type ON tenant_nojomarwa.notifications USING btree (type)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_user_id",
    "indexdef": "CREATE INDEX idx_notifications_user_id ON tenant_nojomarwa.notifications USING btree (user_id)"
  },
  {
    "tablename": "notifications",
    "indexname": "idx_notifications_user_unread",
    "indexdef": "CREATE INDEX idx_notifications_user_unread ON tenant_nojomarwa.notifications USING btree (user_id, is_read) WHERE (is_read = false)"
  },
  {
    "tablename": "notifications",
    "indexname": "notifications_pkey",
    "indexdef": "CREATE UNIQUE INDEX notifications_pkey ON tenant_nojomarwa.notifications USING btree (id)"
  },
  {
    "tablename": "pending_escalation_requests",
    "indexname": "idx_pending_escalation_from_team",
    "indexdef": "CREATE INDEX idx_pending_escalation_from_team ON tenant_nojomarwa.pending_escalation_requests USING btree (from_team_id)"
  },
  {
    "tablename": "pending_escalation_requests",
    "indexname": "idx_pending_escalation_status",
    "indexdef": "CREATE INDEX idx_pending_escalation_status ON tenant_nojomarwa.pending_escalation_requests USING btree (status)"
  },
  {
    "tablename": "pending_escalation_requests",
    "indexname": "idx_pending_escalation_ticket",
    "indexdef": "CREATE INDEX idx_pending_escalation_ticket ON tenant_nojomarwa.pending_escalation_requests USING btree (ticket_id)"
  },
  {
    "tablename": "pending_escalation_requests",
    "indexname": "pending_escalation_requests_pkey",
    "indexdef": "CREATE UNIQUE INDEX pending_escalation_requests_pkey ON tenant_nojomarwa.pending_escalation_requests USING btree (id)"
  },
  {
    "tablename": "pending_status_notifications",
    "indexname": "idx_pending_status_notifications_manager",
    "indexdef": "CREATE INDEX idx_pending_status_notifications_manager ON tenant_nojomarwa.pending_status_notifications USING btree (manager_id) WHERE (action IS NULL)"
  },
  {
    "tablename": "pending_status_notifications",
    "indexname": "idx_pending_status_notifications_team",
    "indexdef": "CREATE INDEX idx_pending_status_notifications_team ON tenant_nojomarwa.pending_status_notifications USING btree (team_id) WHERE (action IS NULL)"
  },
  {
    "tablename": "pending_status_notifications",
    "indexname": "idx_pending_status_notifications_ticket",
    "indexdef": "CREATE INDEX idx_pending_status_notifications_ticket ON tenant_nojomarwa.pending_status_notifications USING btree (ticket_id)"
  },
  {
    "tablename": "pending_status_notifications",
    "indexname": "pending_status_notifications_pkey",
    "indexdef": "CREATE UNIQUE INDEX pending_status_notifications_pkey ON tenant_nojomarwa.pending_status_notifications USING btree (id)"
  },
  {
    "tablename": "pending_transfer_requests",
    "indexname": "idx_transfer_from_agent",
    "indexdef": "CREATE INDEX idx_transfer_from_agent ON tenant_nojomarwa.pending_transfer_requests USING btree (from_agent_id)"
  },
  {
    "tablename": "pending_transfer_requests",
    "indexname": "idx_transfer_status",
    "indexdef": "CREATE INDEX idx_transfer_status ON tenant_nojomarwa.pending_transfer_requests USING btree (status)"
  },
  {
    "tablename": "pending_transfer_requests",
    "indexname": "idx_transfer_ticket",
    "indexdef": "CREATE INDEX idx_transfer_ticket ON tenant_nojomarwa.pending_transfer_requests USING btree (ticket_id)"
  },
  {
    "tablename": "pending_transfer_requests",
    "indexname": "idx_transfer_to_agent",
    "indexdef": "CREATE INDEX idx_transfer_to_agent ON tenant_nojomarwa.pending_transfer_requests USING btree (to_agent_id)"
  },
  {
    "tablename": "pending_transfer_requests",
    "indexname": "pending_transfer_requests_pkey",
    "indexdef": "CREATE UNIQUE INDEX pending_transfer_requests_pkey ON tenant_nojomarwa.pending_transfer_requests USING btree (id)"
  },
  {
    "tablename": "processed_whatsapp_messages",
    "indexname": "idx_processed_whatsapp_messages_time",
    "indexdef": "CREATE INDEX idx_processed_whatsapp_messages_time ON tenant_nojomarwa.processed_whatsapp_messages USING btree (processed_at)"
  },
  {
    "tablename": "processed_whatsapp_messages",
    "indexname": "processed_whatsapp_messages_pkey",
    "indexdef": "CREATE UNIQUE INDEX processed_whatsapp_messages_pkey ON tenant_nojomarwa.processed_whatsapp_messages USING btree (message_id)"
  },
  {
    "tablename": "sla_extension_requests",
    "indexname": "idx_sla_extension_requests_pending",
    "indexdef": "CREATE INDEX idx_sla_extension_requests_pending ON tenant_nojomarwa.sla_extension_requests USING btree (status) WHERE ((status)::text = 'pending'::text)"
  },
  {
    "tablename": "sla_extension_requests",
    "indexname": "idx_sla_extension_requests_requester",
    "indexdef": "CREATE INDEX idx_sla_extension_requests_requester ON tenant_nojomarwa.sla_extension_requests USING btree (requested_by)"
  },
  {
    "tablename": "sla_extension_requests",
    "indexname": "idx_sla_extension_requests_ticket",
    "indexdef": "CREATE INDEX idx_sla_extension_requests_ticket ON tenant_nojomarwa.sla_extension_requests USING btree (ticket_id)"
  },
  {
    "tablename": "sla_extension_requests",
    "indexname": "sla_extension_requests_pkey",
    "indexdef": "CREATE UNIQUE INDEX sla_extension_requests_pkey ON tenant_nojomarwa.sla_extension_requests USING btree (id)"
  },
  {
    "tablename": "suggested_questions",
    "indexname": "idx_nojomarwa_sq_active",
    "indexdef": "CREATE INDEX idx_nojomarwa_sq_active ON tenant_nojomarwa.suggested_questions USING btree (is_active, display_order)"
  },
  {
    "tablename": "suggested_questions",
    "indexname": "suggested_questions_pkey",
    "indexdef": "CREATE UNIQUE INDEX suggested_questions_pkey ON tenant_nojomarwa.suggested_questions USING btree (id)"
  },
  {
    "tablename": "teams",
    "indexname": "idx_teams_manager_id",
    "indexdef": "CREATE INDEX idx_teams_manager_id ON tenant_nojomarwa.teams USING btree (manager_id)"
  },
  {
    "tablename": "teams",
    "indexname": "teams_is_active_idx",
    "indexdef": "CREATE INDEX teams_is_active_idx ON tenant_nojomarwa.teams USING btree (is_active) WHERE (is_active = true)"
  },
  {
    "tablename": "teams",
    "indexname": "teams_name_idx",
    "indexdef": "CREATE INDEX teams_name_idx ON tenant_nojomarwa.teams USING btree (name)"
  },
  {
    "tablename": "teams",
    "indexname": "teams_pkey",
    "indexdef": "CREATE UNIQUE INDEX teams_pkey ON tenant_nojomarwa.teams USING btree (id)"
  },
  {
    "tablename": "ticket_categories",
    "indexname": "ticket_categories_parent_id_idx",
    "indexdef": "CREATE INDEX ticket_categories_parent_id_idx ON tenant_nojomarwa.ticket_categories USING btree (parent_id)"
  },
  {
    "tablename": "ticket_categories",
    "indexname": "ticket_categories_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_categories_pkey ON tenant_nojomarwa.ticket_categories USING btree (id)"
  },
  {
    "tablename": "ticket_escalation_history",
    "indexname": "idx_escalation_history_created_at",
    "indexdef": "CREATE INDEX idx_escalation_history_created_at ON tenant_nojomarwa.ticket_escalation_history USING btree (created_at DESC)"
  },
  {
    "tablename": "ticket_escalation_history",
    "indexname": "idx_escalation_history_ticket_id",
    "indexdef": "CREATE INDEX idx_escalation_history_ticket_id ON tenant_nojomarwa.ticket_escalation_history USING btree (ticket_id)"
  },
  {
    "tablename": "ticket_escalation_history",
    "indexname": "idx_escalation_history_to_team",
    "indexdef": "CREATE INDEX idx_escalation_history_to_team ON tenant_nojomarwa.ticket_escalation_history USING btree (to_team_id)"
  },
  {
    "tablename": "ticket_escalation_history",
    "indexname": "ticket_escalation_history_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_escalation_history_pkey ON tenant_nojomarwa.ticket_escalation_history USING btree (id)"
  },
  {
    "tablename": "ticket_messages",
    "indexname": "ticket_messages_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_messages_pkey ON tenant_nojomarwa.ticket_messages USING btree (id)"
  },
  {
    "tablename": "ticket_messages",
    "indexname": "ticket_messages_ticket_id_idx",
    "indexdef": "CREATE INDEX ticket_messages_ticket_id_idx ON tenant_nojomarwa.ticket_messages USING btree (ticket_id)"
  },
  {
    "tablename": "ticket_priorities",
    "indexname": "ticket_priorities_level_key",
    "indexdef": "CREATE UNIQUE INDEX ticket_priorities_level_key ON tenant_nojomarwa.ticket_priorities USING btree (level)"
  },
  {
    "tablename": "ticket_priorities",
    "indexname": "ticket_priorities_name_key",
    "indexdef": "CREATE UNIQUE INDEX ticket_priorities_name_key ON tenant_nojomarwa.ticket_priorities USING btree (name)"
  },
  {
    "tablename": "ticket_priorities",
    "indexname": "ticket_priorities_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_priorities_pkey ON tenant_nojomarwa.ticket_priorities USING btree (id)"
  },
  {
    "tablename": "ticket_settings",
    "indexname": "idx_nojomarwa_ticket_settings_singleton",
    "indexdef": "CREATE UNIQUE INDEX idx_nojomarwa_ticket_settings_singleton ON tenant_nojomarwa.ticket_settings USING btree ((true))"
  },
  {
    "tablename": "ticket_settings",
    "indexname": "ticket_settings_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_settings_pkey ON tenant_nojomarwa.ticket_settings USING btree (id)"
  },
  {
    "tablename": "ticket_status_history",
    "indexname": "idx_ticket_status_history_created_at",
    "indexdef": "CREATE INDEX idx_ticket_status_history_created_at ON tenant_nojomarwa.ticket_status_history USING btree (created_at DESC)"
  },
  {
    "tablename": "ticket_status_history",
    "indexname": "idx_ticket_status_history_ticket_id",
    "indexdef": "CREATE INDEX idx_ticket_status_history_ticket_id ON tenant_nojomarwa.ticket_status_history USING btree (ticket_id)"
  },
  {
    "tablename": "ticket_status_history",
    "indexname": "idx_ticket_status_history_to_status",
    "indexdef": "CREATE INDEX idx_ticket_status_history_to_status ON tenant_nojomarwa.ticket_status_history USING btree (to_status)"
  },
  {
    "tablename": "ticket_status_history",
    "indexname": "ticket_status_history_pkey",
    "indexdef": "CREATE UNIQUE INDEX ticket_status_history_pkey ON tenant_nojomarwa.ticket_status_history USING btree (id)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_nojomarwa_tickets_is_escalated",
    "indexdef": "CREATE INDEX idx_nojomarwa_tickets_is_escalated ON tenant_nojomarwa.tickets USING btree (is_escalated) WHERE (is_escalated = true)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_assignee_id_status",
    "indexdef": "CREATE INDEX idx_tickets_assignee_id_status ON tenant_nojomarwa.tickets USING btree (assignee_id, status) WHERE (assignee_id IS NOT NULL)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_created_at",
    "indexdef": "CREATE INDEX idx_tickets_created_at ON tenant_nojomarwa.tickets USING btree (created_at)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_escalated_from_team",
    "indexdef": "CREATE INDEX idx_tickets_escalated_from_team ON tenant_nojomarwa.tickets USING btree (escalated_from_team_id) WHERE (escalated_from_team_id IS NOT NULL)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_escalation_count",
    "indexdef": "CREATE INDEX idx_tickets_escalation_count ON tenant_nojomarwa.tickets USING btree (escalation_count) WHERE (escalation_count > 0)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_needs_manager_review",
    "indexdef": "CREATE INDEX idx_tickets_needs_manager_review ON tenant_nojomarwa.tickets USING btree (team_id, needs_manager_review) WHERE (needs_manager_review = true)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_requester_id_status",
    "indexdef": "CREATE INDEX idx_tickets_requester_id_status ON tenant_nojomarwa.tickets USING btree (requester_id, status) WHERE (requester_id IS NOT NULL)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_resolution_due_at",
    "indexdef": "CREATE INDEX idx_tickets_resolution_due_at ON tenant_nojomarwa.tickets USING btree (resolution_due_at) WHERE ((status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'pending'::character varying])::text[]))"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_resolved_at",
    "indexdef": "CREATE INDEX idx_tickets_resolved_at ON tenant_nojomarwa.tickets USING btree (resolved_at) WHERE (resolved_at IS NOT NULL)"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_response_due_at",
    "indexdef": "CREATE INDEX idx_tickets_response_due_at ON tenant_nojomarwa.tickets USING btree (response_due_at) WHERE ((status)::text = ANY ((ARRAY['open'::character varying, 'in_progress'::character varying, 'pending'::character varying])::text[]))"
  },
  {
    "tablename": "tickets",
    "indexname": "idx_tickets_source",
    "indexdef": "CREATE INDEX idx_tickets_source ON tenant_nojomarwa.tickets USING btree (source)"
  },
  {
    "tablename": "tickets",
    "indexname": "tickets_category_id_idx",
    "indexdef": "CREATE INDEX tickets_category_id_idx ON tenant_nojomarwa.tickets USING btree (category_id)"
  },
  {
    "tablename": "tickets",
    "indexname": "tickets_pkey",
    "indexdef": "CREATE UNIQUE INDEX tickets_pkey ON tenant_nojomarwa.tickets USING btree (id)"
  },
  {
    "tablename": "tickets",
    "indexname": "tickets_priority_id_idx",
    "indexdef": "CREATE INDEX tickets_priority_id_idx ON tenant_nojomarwa.tickets USING btree (priority_id)"
  },
  {
    "tablename": "tickets",
    "indexname": "tickets_status_idx",
    "indexdef": "CREATE INDEX tickets_status_idx ON tenant_nojomarwa.tickets USING btree (status)"
  },
  {
    "tablename": "users",
    "indexname": "users_auth_user_id_idx",
    "indexdef": "CREATE INDEX users_auth_user_id_idx ON tenant_nojomarwa.users USING btree (auth_user_id)"
  },
  {
    "tablename": "users",
    "indexname": "users_email_idx",
    "indexdef": "CREATE INDEX users_email_idx ON tenant_nojomarwa.users USING btree (email)"
  },
  {
    "tablename": "users",
    "indexname": "users_pkey",
    "indexdef": "CREATE UNIQUE INDEX users_pkey ON tenant_nojomarwa.users USING btree (id)"
  },
  {
    "tablename": "users",
    "indexname": "users_team_id_idx",
    "indexdef": "CREATE INDEX users_team_id_idx ON tenant_nojomarwa.users USING btree (team_id)"
  },
  {
    "tablename": "whatsapp_contacts",
    "indexname": "idx_whatsapp_contacts_auth",
    "indexdef": "CREATE INDEX idx_whatsapp_contacts_auth ON tenant_nojomarwa.whatsapp_contacts USING btree (auth_status)"
  },
  {
    "tablename": "whatsapp_contacts",
    "indexname": "idx_whatsapp_contacts_phone",
    "indexdef": "CREATE INDEX idx_whatsapp_contacts_phone ON tenant_nojomarwa.whatsapp_contacts USING btree (phone_number)"
  },
  {
    "tablename": "whatsapp_contacts",
    "indexname": "idx_whatsapp_contacts_user",
    "indexdef": "CREATE INDEX idx_whatsapp_contacts_user ON tenant_nojomarwa.whatsapp_contacts USING btree (user_id) WHERE (user_id IS NOT NULL)"
  },
  {
    "tablename": "whatsapp_contacts",
    "indexname": "whatsapp_contacts_phone_unique",
    "indexdef": "CREATE UNIQUE INDEX whatsapp_contacts_phone_unique ON tenant_nojomarwa.whatsapp_contacts USING btree (phone_number)"
  },
  {
    "tablename": "whatsapp_contacts",
    "indexname": "whatsapp_contacts_pkey",
    "indexdef": "CREATE UNIQUE INDEX whatsapp_contacts_pkey ON tenant_nojomarwa.whatsapp_contacts USING btree (id)"
  },
  {
    "tablename": "whatsapp_message_queue",
    "indexname": "idx_whatsapp_queue_scheduled",
    "indexdef": "CREATE INDEX idx_whatsapp_queue_scheduled ON tenant_nojomarwa.whatsapp_message_queue USING btree (scheduled_at) WHERE ((status)::text = 'pending'::text)"
  },
  {
    "tablename": "whatsapp_message_queue",
    "indexname": "idx_whatsapp_queue_status",
    "indexdef": "CREATE INDEX idx_whatsapp_queue_status ON tenant_nojomarwa.whatsapp_message_queue USING btree (status) WHERE ((status)::text = ANY ((ARRAY['pending'::character varying, 'sending'::character varying])::text[]))"
  },
  {
    "tablename": "whatsapp_message_queue",
    "indexname": "whatsapp_message_queue_pkey",
    "indexdef": "CREATE UNIQUE INDEX whatsapp_message_queue_pkey ON tenant_nojomarwa.whatsapp_message_queue USING btree (id)"
  },
  {
    "tablename": "widget_config",
    "indexname": "widget_config_pkey",
    "indexdef": "CREATE UNIQUE INDEX widget_config_pkey ON tenant_nojomarwa.widget_config USING btree (id)"
  }
]