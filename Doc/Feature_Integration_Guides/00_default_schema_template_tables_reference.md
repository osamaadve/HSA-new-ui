[
{
"table_name": "attachments",
"full_definition": "CREATE TABLE template.attachments (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid,\n\tmessage_id uuid,\n\tfile_name character varying(255) NOT NULL,\n\tfile_path text NOT NULL,\n\tfile_size bigint NOT NULL,\n\tmime_type character varying(100) NOT NULL,\n\tuploaded_by uuid NOT NULL,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "business_settings",
"full_definition": "CREATE TABLE template.business_settings (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tworking_days integer[] NOT NULL DEFAULT ARRAY[0, 1, 2, 3, 4],\n\tworking_hours_start time without time zone NOT NULL DEFAULT '08:00:00'::time without time zone,\n\tworking_hours_end time without time zone NOT NULL DEFAULT '17:00:00'::time without time zone,\n\ttimezone character varying NOT NULL DEFAULT 'Asia/Riyadh'::character varying,\n\tholiday_dates date[] DEFAULT ARRAY[]::date[],\n\tholiday_names text[] DEFAULT ARRAY[]::text[],\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tworking_hours jsonb DEFAULT '{\"friday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": true}, \"monday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": true}, \"sunday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": false}, \"tuesday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": true}, \"saturday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": false}, \"thursday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": true}, \"wednesday\": {\"end\": \"17:00\", \"start\": \"09:00\", \"enabled\": true}}'::jsonb,\n\tholidays jsonb DEFAULT '[]'::jsonb\n);"
},
{
"table_name": "chat_attachments",
"full_definition": "CREATE TABLE template.chat_attachments (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tmessage_id uuid,\n\tsession_id uuid,\n\tfile_name text NOT NULL,\n\tfile_path text NOT NULL,\n\tfile_type text,\n\tfile_size integer,\n\tcreated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "chat_handoff_requests",
"full_definition": "CREATE TABLE template.chat_handoff_requests (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tsession_id uuid NOT NULL,\n\tstatus character varying(20) DEFAULT 'pending'::character varying,\n\tassigned_agent_id uuid,\n\trequested_at timestamp with time zone DEFAULT now(),\n\taccepted_at timestamp with time zone,\n\tdeclined_at timestamp with time zone,\n\texpired_at timestamp with time zone,\n\tsummary text,\n\tpriority character varying(10) DEFAULT 'normal'::character varying,\n\treason text,\n\tmetadata jsonb DEFAULT '{}'::jsonb\n);"
},
{
"table_name": "chat_messages",
"full_definition": "CREATE TABLE template.chat_messages (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tsession_id uuid NOT NULL,\n\trole character varying(20) NOT NULL,\n\tcontent text NOT NULL,\n\tsources jsonb,\n\tembedding vector(768),\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tfeedback character varying(10),\n\tfeedback_at timestamp with time zone,\n\tagent_id uuid,\n\tdelivery_status character varying(20),\n\texternal_message_id character varying(100)\n);"
},
{
"table_name": "chat_sessions",
"full_definition": "CREATE TABLE template.chat_sessions (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tuser_id uuid,\n\tticket_id uuid,\n\ttitle character varying(255),\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tstarted_at timestamp with time zone DEFAULT now(),\n\tended_at timestamp with time zone,\n\tlast_message_at timestamp with time zone DEFAULT now(),\n\tchannel character varying(30) DEFAULT 'web'::character varying,\n\twhatsapp_contact_id uuid,\n\texternal_id character varying(100)\n);"
},
{
"table_name": "districts",
"full_definition": "CREATE TABLE template.districts (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tcode character varying(50) NOT NULL,\n\tname_ar character varying(100) NOT NULL,\n\tname_en character varying(100) NOT NULL,\n\tparent_district_id uuid,\n\tdistrict_type character varying(20) DEFAULT 'district'::character varying,\n\tdisplay_order integer DEFAULT 0,\n\tis_active boolean DEFAULT true,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "global_escalation_settings",
"full_definition": "CREATE TABLE template.global_escalation_settings (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tescalation_enabled boolean NOT NULL DEFAULT true,\n\tallowed_escalation_matrix jsonb NOT NULL DEFAULT '{\"allowed_paths\": [], \"deny_all_except_listed\": true}'::jsonb,\n\trequire_escalation_reason boolean NOT NULL DEFAULT true,\n\tnotify_source_manager_on_escalation boolean NOT NULL DEFAULT true,\n\tmax_escalations_per_ticket integer NOT NULL DEFAULT 3,\n\tescalation_cooldown_hours integer NOT NULL DEFAULT 1,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tauto_escalation_enabled boolean NOT NULL DEFAULT false,\n\tauto_escalation_thresholds jsonb NOT NULL DEFAULT '{\"warning_percent\": 50, \"critical_percent\": 80, \"response_threshold_hours\": 24, \"resolution_threshold_hours\": 72}'::jsonb,\n\tnotify_requester_on_escalation boolean NOT NULL DEFAULT false\n);"
},
{
"table_name": "knowledge_articles",
"full_definition": "CREATE TABLE template.knowledge_articles (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\ttitle character varying(500) NOT NULL,\n\tcontent text NOT NULL,\n\tsummary text,\n\tcategory character varying(100),\n\ttags text[] DEFAULT '{}'::text[],\n\tsource_file_path text,\n\tsource_file_name character varying(255),\n\tsource_file_type character varying(50),\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tis_published boolean DEFAULT true,\n\tis_processing boolean DEFAULT false,\n\tprocessing_error text,\n\tcreated_by uuid,\n\tupdated_by uuid,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "knowledge_embeddings",
"full_definition": "CREATE TABLE template.knowledge_embeddings (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tarticle_id uuid NOT NULL,\n\tchunk_index integer NOT NULL,\n\tchunk_text text NOT NULL,\n\tchunk_tokens integer,\n\tembedding vector(768),\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "messaging_channels",
"full_definition": "CREATE TABLE template.messaging_channels (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tchannel_type character varying(30) NOT NULL,\n\tprovider character varying(30) NOT NULL,\n\tis_enabled boolean DEFAULT false,\n\tconfig jsonb DEFAULT '{}'::jsonb,\n\twebhook_secret text,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now(),\n\tprovider_type character varying(30) DEFAULT 'waha'::character varying,\n\tsession_name character varying(100),\n\tphone_number character varying(20),\n\tsession_status character varying(20) DEFAULT 'disconnected'::character varying,\n\tlast_connected_at timestamp with time zone,\n\tauth_settings jsonb DEFAULT '{\"max_otp_attempts\": 3, \"otp_expiry_minutes\": 10, \"allow_guest_tickets\": true, \"authenticated_greeting\": \"مرحباً {name}! كيف يمكنني مساعدتك اليوم؟\", \"require_name_for_guest\": true, \"session_timeout_minutes\": 30, \"unauthenticated_greeting\": \"مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟\", \"prompt_linking_after_messages\": 5}'::jsonb,\n\trate_limits jsonb DEFAULT '{\"messages_per_day\": 1000, \"messages_per_hour\": 500, \"messages_per_minute\": 30}'::jsonb\n);"
},
{
"table_name": "notifications",
"full_definition": "CREATE TABLE template.notifications (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tuser_id uuid NOT NULL,\n\ttype character varying(50) NOT NULL,\n\ttitle character varying(255) NOT NULL,\n\tcontent text NOT NULL,\n\tpriority character varying(20) NOT NULL DEFAULT 'medium'::character varying,\n\tis_read boolean NOT NULL DEFAULT false,\n\tdata jsonb NOT NULL DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "pending_escalation_requests",
"full_definition": "CREATE TABLE template.pending_escalation_requests (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tfrom_team_id uuid NOT NULL,\n\tto_team_id uuid NOT NULL,\n\trequested_by uuid NOT NULL,\n\treason text NOT NULL,\n\tstatus character varying(20) DEFAULT 'pending'::character varying,\n\treviewed_by uuid,\n\treview_notes text,\n\trequested_at timestamp with time zone DEFAULT now(),\n\treviewed_at timestamp with time zone,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "pending_status_notifications",
"full_definition": "CREATE TABLE template.pending_status_notifications (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tagent_id uuid NOT NULL,\n\treason text NOT NULL,\n\tteam_id uuid,\n\tmanager_id uuid,\n\taction character varying(20) DEFAULT NULL::character varying,\n\taction_by uuid,\n\taction_notes text,\n\tnew_assignee_id uuid,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\treviewed_at timestamp with time zone\n);"
},
{
"table_name": "pending_transfer_requests",
"full_definition": "CREATE TABLE template.pending_transfer_requests (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tfrom_agent_id uuid NOT NULL,\n\tto_agent_id uuid NOT NULL,\n\treason text NOT NULL,\n\tstatus character varying(20) DEFAULT 'pending'::character varying,\n\treview_notes text,\n\trequested_at timestamp with time zone DEFAULT now(),\n\treviewed_at timestamp with time zone,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "processed_whatsapp_messages",
"full_definition": "CREATE TABLE template.processed_whatsapp_messages (\n\tmessage_id character varying(100) NOT NULL,\n\tcontact_id uuid,\n\tprocessed_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "service_catalog",
"full_definition": "CREATE TABLE template.service_catalog (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tsection_code character varying(20) NOT NULL,\n\tsection_name_ar character varying(100) NOT NULL,\n\tagency_name_ar character varying(200),\n\tservice_name_ar character varying(200) NOT NULL,\n\tdescription_ar text,\n\tconditions jsonb DEFAULT '[]'::jsonb,\n\trequired_documents jsonb DEFAULT '[]'::jsonb,\n\tfees_text character varying(100),\n\tfees_amount integer,\n\tduration_text character varying(100),\n\tduration_hours integer,\n\tworkflow jsonb DEFAULT '[]'::jsonb,\n\tcategory_id uuid,\n\tknowledge_article_id uuid,\n\tlegal_reference text,\n\tdisplay_order integer DEFAULT 0,\n\tis_active boolean DEFAULT true,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "sla_extension_requests",
"full_definition": "CREATE TABLE template.sla_extension_requests (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\trequested_by uuid NOT NULL,\n\textension_type character varying NOT NULL,\n\toriginal_deadline timestamp with time zone NOT NULL,\n\trequested_deadline timestamp with time zone NOT NULL,\n\textension_hours integer NOT NULL,\n\treason text NOT NULL,\n\tstatus character varying NOT NULL DEFAULT 'pending'::character varying,\n\treviewed_by uuid,\n\treview_notes text,\n\treviewed_at timestamp with time zone,\n\trequest_number integer NOT NULL DEFAULT 1,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "suggested_questions",
"full_definition": "CREATE TABLE template.suggested_questions (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tquestion text NOT NULL,\n\tcategory character varying(100),\n\tdisplay_order integer DEFAULT 0,\n\tis_active boolean DEFAULT true,\n\tcreated_by uuid,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "teams",
"full_definition": "CREATE TABLE template.teams (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tname character varying(255) NOT NULL,\n\tdescription text,\n\tsettings jsonb NOT NULL DEFAULT '{\"auto_assign\": true, \"distribution_method\": \"round_robin\", \"max_tickets_per_agent\": 20}'::jsonb,\n\tis_active boolean NOT NULL DEFAULT true,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tmanager_id uuid,\n\tescalation_settings jsonb NOT NULL DEFAULT '{\"allowed_target_teams\": [], \"allow_agent_escalation\": false, \"auto_assign_on_receive\": true, \"require_manager_approval\": false, \"notify_on_incoming_escalation\": [\"manager\"]}'::jsonb,\n\tstatus_permissions jsonb DEFAULT '{\"allow_agent_close\": false, \"allow_agent_pending\": true}'::jsonb\n);"
},
{
"table_name": "ticket_categories",
"full_definition": "CREATE TABLE template.ticket_categories (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tname character varying(100) NOT NULL,\n\tdescription text,\n\tparent_id uuid,\n\tis_active boolean NOT NULL DEFAULT true,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tdefault_priority_id uuid,\n\tdefault_team_id uuid,\n\tsla_response_hours integer,\n\tsla_resolution_hours integer,\n\ticon character varying(50),\n\tsection_code character varying(20)\n);"
},
{
"table_name": "ticket_escalation_history",
"full_definition": "CREATE TABLE template.ticket_escalation_history (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tescalation_number integer NOT NULL,\n\tfrom_team_id uuid,\n\tfrom_team_name character varying,\n\tto_team_id uuid NOT NULL,\n\tto_team_name character varying,\n\tescalated_by uuid NOT NULL,\n\tescalated_by_name character varying,\n\tescalated_by_role character varying,\n\treason text NOT NULL,\n\tprevious_response_due_at timestamp with time zone,\n\tprevious_resolution_due_at timestamp with time zone,\n\tprevious_sla_status character varying,\n\tnew_response_due_at timestamp with time zone,\n\tnew_resolution_due_at timestamp with time zone,\n\twas_pending_extension_cancelled boolean DEFAULT false,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "ticket_messages",
"full_definition": "CREATE TABLE template.ticket_messages (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tsender_id uuid NOT NULL,\n\tcontent text NOT NULL,\n\tis_internal boolean NOT NULL DEFAULT false,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "ticket_priorities",
"full_definition": "CREATE TABLE template.ticket_priorities (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tname character varying(50) NOT NULL,\n\tlevel integer NOT NULL,\n\tcolor character varying(7),\n\tresponse_time_hours integer NOT NULL DEFAULT 4,\n\tis_default boolean NOT NULL DEFAULT false,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tresolution_time_hours integer NOT NULL DEFAULT 24\n);"
},
{
"table_name": "ticket_settings",
"full_definition": "CREATE TABLE template.ticket_settings (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tpriority_mode character varying NOT NULL DEFAULT 'auto'::character varying,\n\tallow_priority_override_roles character varying[] DEFAULT ARRAY['support_manager'::text, 'system_admin'::text],\n\trequire_category_selection boolean NOT NULL DEFAULT true,\n\tshow_sla_preview boolean NOT NULL DEFAULT true,\n\tshow_priority_to_customer boolean NOT NULL DEFAULT false,\n\tdefault_source character varying DEFAULT 'web'::character varying,\n\tauto_assign_on_create boolean NOT NULL DEFAULT true,\n\trequire_description boolean NOT NULL DEFAULT true,\n\tmin_description_length integer DEFAULT 20,\n\tallow_customer_priority_selection boolean NOT NULL DEFAULT false,\n\tallow_customer_team_selection boolean NOT NULL DEFAULT false,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "ticket_status_history",
"full_definition": "CREATE TABLE template.ticket_status_history (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_id uuid NOT NULL,\n\tfrom_status character varying NOT NULL,\n\tto_status character varying NOT NULL,\n\tchanged_by uuid NOT NULL,\n\tchanged_by_role character varying NOT NULL,\n\treason text,\n\tsolution_summary text,\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now()\n);"
},
{
"table_name": "tickets",
"full_definition": "CREATE TABLE template.tickets (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tticket_number integer NOT NULL DEFAULT nextval('template.tickets_ticket_number_seq'::regclass),\n\tsubject character varying(255) NOT NULL,\n\tdescription text,\n\tstatus character varying(50) NOT NULL DEFAULT 'open'::character varying,\n\tpriority_id uuid,\n\tcategory_id uuid,\n\trequester_id uuid,\n\tassignee_id uuid,\n\tteam_id uuid,\n\tsource character varying(50) DEFAULT 'web'::character varying,\n\ttags text[] DEFAULT ARRAY[]::text[],\n\tmetadata jsonb NOT NULL DEFAULT '{}'::jsonb,\n\tdue_date timestamp with time zone,\n\tfirst_response_at timestamp with time zone,\n\tresolved_at timestamp with time zone,\n\tclosed_at timestamp with time zone,\n\tsla_deadline timestamp with time zone,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tis_escalated boolean NOT NULL DEFAULT false,\n\tescalation_reason text,\n\tescalation_type character varying(20) DEFAULT 'auto'::character varying,\n\tescalated_at timestamp with time zone,\n\tchat_session_id uuid,\n\tresponse_due_at timestamp with time zone,\n\tresolution_due_at timestamp with time zone,\n\tescalated_from_team_id uuid,\n\tescalated_by_user_id uuid,\n\tescalation_count integer NOT NULL DEFAULT 0,\n\tneeds_manager_review boolean NOT NULL DEFAULT false,\n\tmanager_review_reason text,\n\tmanager_review_requested_at timestamp with time zone,\n\tmanager_review_requested_by uuid,\n\tsolved_at timestamp with time zone,\n\tclient_evaluation character varying,\n\tclient_evaluation_at timestamp with time zone,\n\tclient_evaluation_notes text,\n\tclient_evaluation_rating integer,\n\twhatsapp_contact_id uuid,\n\tdistrict_id uuid,\n\tservice_catalog_id uuid\n);"
},
{
"table_name": "users",
"full_definition": "CREATE TABLE template.users (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tauth_user_id uuid NOT NULL,\n\temail character varying(255) NOT NULL,\n\tfull_name character varying(255),\n\trole character varying(50) NOT NULL DEFAULT 'customer'::character varying,\n\tteam_id uuid,\n\tavatar_url text,\n\tis_active boolean NOT NULL DEFAULT true,\n\tcreated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tupdated_at timestamp with time zone NOT NULL DEFAULT now(),\n\tnotification_preferences jsonb DEFAULT '{\"sms\": false, \"push\": true, \"email\": true, \"events\": {\"sla_breach\": {\"sms\": true, \"push\": true, \"email\": true, \"in_app\": true}, \"sla_warning\": {\"sms\": false, \"push\": false, \"email\": true, \"in_app\": true}, \"ticket_created\": {\"sms\": false, \"push\": true, \"email\": true, \"in_app\": true}, \"ticket_updated\": {\"sms\": false, \"push\": false, \"email\": false, \"in_app\": true}, \"ticket_assigned\": {\"sms\": false, \"push\": true, \"email\": true, \"in_app\": true}, \"message_received\": {\"sms\": false, \"push\": true, \"email\": true, \"in_app\": true}}, \"in_app\": true}'::jsonb,\n\tlast_login_at timestamp with time zone,\n\tdistrict_id uuid\n);"
},
{
"table_name": "whatsapp_contacts",
"full_definition": "CREATE TABLE template.whatsapp_contacts (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tphone_number character varying(20) NOT NULL,\n\tuser_id uuid,\n\tdisplay_name character varying(100),\n\tauth_status character varying(20) NOT NULL DEFAULT 'unauthenticated'::character varying,\n\tverification_code character varying(10),\n\tverification_expires_at timestamp with time zone,\n\tverification_attempts integer DEFAULT 0,\n\tpending_email character varying(255),\n\tlast_verified_at timestamp with time zone,\n\tpreferred_language character varying(10) DEFAULT 'ar'::character varying,\n\tlast_message_at timestamp with time zone,\n\ttotal_messages integer DEFAULT 0,\n\ttotal_sessions integer DEFAULT 0,\n\tcurrent_session_id uuid,\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "whatsapp_message_queue",
"full_definition": "CREATE TABLE template.whatsapp_message_queue (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tcontact_id uuid,\n\tphone_number character varying(20) NOT NULL,\n\tmessage_text text NOT NULL,\n\tmessage_type character varying(20) DEFAULT 'text'::character varying,\n\tstatus character varying(20) DEFAULT 'pending'::character varying,\n\texternal_message_id character varying(100),\n\tretry_count integer DEFAULT 0,\n\tmax_retries integer DEFAULT 5,\n\tlast_error text,\n\tscheduled_at timestamp with time zone DEFAULT now(),\n\tsent_at timestamp with time zone,\n\tdelivered_at timestamp with time zone,\n\tread_at timestamp with time zone,\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "widget_config",
"full_definition": "CREATE TABLE template.widget_config (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tis_enabled boolean DEFAULT true,\n\tallowed_domains text[] DEFAULT '{}'::text[],\n\tprimary_color character varying(20) DEFAULT '#3B82F6'::character varying,\n\tgreeting_message text DEFAULT 'مرحباً! كيف يمكنني مساعدتك؟'::text,\n\t\"position\" character varying(20) DEFAULT 'bottom-right'::character varying,\n\tlogo_url text,\n\tcustom_css text,\n\tmetadata jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now()\n);"
},
{
"table_name": "contact_lists",
"full_definition": "CREATE TABLE template.contact_lists (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tname character varying(100) NOT NULL,\n\tdescription text,\n\tlist_type character varying(20) DEFAULT 'manual'::character varying,\n\tfilter_criteria jsonb DEFAULT '{}'::jsonb,\n\tcontact_count integer DEFAULT 0,\n\tlast_sync_at timestamp with time zone,\n\tis_active boolean DEFAULT true,\n\tcreated_by uuid,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now(),\n\tCONSTRAINT contact_lists_pkey PRIMARY KEY (id),\n\tCONSTRAINT contact_lists_list_type_check CHECK (list_type IN ('manual', 'dynamic', 'import'))\n);"
},
{
"table_name": "contact_list_members",
"full_definition": "CREATE TABLE template.contact_list_members (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tlist_id uuid NOT NULL,\n\tuser_id uuid,\n\tphone_number character varying(20),\n\temail character varying(200),\n\tdisplay_name character varying(200),\n\twhatsapp_contact_id uuid,\n\tmessenger_contact_id uuid,\n\tinstagram_contact_id uuid,\n\ttelegram_contact_id uuid,\n\tis_subscribed boolean DEFAULT true,\n\tunsubscribed_at timestamp with time zone,\n\ttags jsonb DEFAULT '[]'::jsonb,\n\tcustom_fields jsonb DEFAULT '{}'::jsonb,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tCONSTRAINT contact_list_members_pkey PRIMARY KEY (id),\n\tCONSTRAINT contact_list_members_list_fk FOREIGN KEY (list_id) REFERENCES template.contact_lists(id) ON DELETE CASCADE,\n\tCONSTRAINT list_members_phone_unique UNIQUE (list_id, phone_number),\n\tCONSTRAINT list_members_email_unique UNIQUE (list_id, email),\n\tCONSTRAINT list_members_user_unique UNIQUE (list_id, user_id)\n);"
},
{
"table_name": "broadcasts",
"full_definition": "CREATE TABLE template.broadcasts (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tname character varying(200) NOT NULL,\n\tdescription text,\n\tlist_id uuid,\n\taudience_type character varying(20) DEFAULT 'list'::character varying,\n\taudience_filter jsonb DEFAULT '{}'::jsonb,\n\tsubject text,\n\tmessage_text text NOT NULL,\n\tmessage_template_id character varying(100),\n\tmessage_template_params jsonb DEFAULT '[]'::jsonb,\n\tchannels jsonb NOT NULL DEFAULT '[\"whatsapp\"]'::jsonb,\n\tschedule_type character varying(20) DEFAULT 'immediate'::character varying,\n\tscheduled_at timestamp with time zone,\n\ttimezone character varying(50) DEFAULT 'Asia/Riyadh'::character varying,\n\tmessages_per_second integer DEFAULT 10,\n\trespect_quiet_hours boolean DEFAULT true,\n\tquiet_start_time time without time zone DEFAULT '21:00'::time,\n\tquiet_end_time time without time zone DEFAULT '08:00'::time,\n\tstatus character varying(20) DEFAULT 'draft'::character varying,\n\ttotal_recipients integer DEFAULT 0,\n\tsent_count integer DEFAULT 0,\n\tdelivered_count integer DEFAULT 0,\n\tread_count integer DEFAULT 0,\n\tfailed_count integer DEFAULT 0,\n\tskipped_count integer DEFAULT 0,\n\tstarted_at timestamp with time zone,\n\tpaused_at timestamp with time zone,\n\tcompleted_at timestamp with time zone,\n\tcreated_by uuid,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now(),\n\tCONSTRAINT broadcasts_pkey PRIMARY KEY (id),\n\tCONSTRAINT broadcasts_list_fk FOREIGN KEY (list_id) REFERENCES template.contact_lists(id) ON DELETE SET NULL,\n\tCONSTRAINT broadcasts_audience_type_check CHECK (audience_type IN ('list', 'segment', 'all')),\n\tCONSTRAINT broadcasts_schedule_type_check CHECK (schedule_type IN ('immediate', 'scheduled')),\n\tCONSTRAINT broadcasts_status_check CHECK (status IN ('draft', 'scheduled', 'sending', 'paused', 'completed', 'cancelled', 'failed'))\n);"
},
{
"table_name": "broadcast_recipients",
"full_definition": "CREATE TABLE template.broadcast_recipients (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tbroadcast_id uuid NOT NULL,\n\tuser_id uuid,\n\tphone_number character varying(20),\n\temail character varying(200),\n\tdisplay_name character varying(200),\n\twhatsapp_contact_id uuid,\n\tmessenger_contact_id uuid,\n\tinstagram_contact_id uuid,\n\ttelegram_contact_id uuid,\n\tstatus character varying(20) DEFAULT 'pending'::character varying,\n\tchannel_status jsonb DEFAULT '{}'::jsonb,\n\tsent_at timestamp with time zone,\n\tdelivered_at timestamp with time zone,\n\tread_at timestamp with time zone,\n\tfailed_at timestamp with time zone,\n\terror_message text,\n\tretry_count integer DEFAULT 0,\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tCONSTRAINT broadcast_recipients_pkey PRIMARY KEY (id),\n\tCONSTRAINT broadcast_recipients_broadcast_fk FOREIGN KEY (broadcast_id) REFERENCES template.broadcasts(id) ON DELETE CASCADE,\n\tCONSTRAINT broadcast_recipients_status_check CHECK (status IN ('pending', 'queued', 'sent', 'delivered', 'read', 'failed', 'skipped'))\n);"
},
{
"table_name": "email_config",
"full_definition": "CREATE TABLE template.email_config (\n\tid uuid NOT NULL DEFAULT gen_random_uuid(),\n\tprovider character varying(30) NOT NULL,\n\tconfig jsonb DEFAULT '{}'::jsonb,\n\tfrom_email character varying(200) NOT NULL,\n\tfrom_name character varying(100),\n\treply_to character varying(200),\n\tis_enabled boolean DEFAULT true,\n\tdaily_limit integer DEFAULT 1000,\n\trate_limit_per_second integer DEFAULT 10,\n\tsent_today integer DEFAULT 0,\n\tlast_sent_at timestamp with time zone,\n\tlast_reset_at timestamp with time zone DEFAULT now(),\n\tcreated_at timestamp with time zone DEFAULT now(),\n\tupdated_at timestamp with time zone DEFAULT now(),\n\tCONSTRAINT email_config_pkey PRIMARY KEY (id),\n\tCONSTRAINT email_config_provider_check CHECK (provider IN ('sendgrid', 'resend', 'mailgun', 'ses', 'smtp'))\n);"
}
]
