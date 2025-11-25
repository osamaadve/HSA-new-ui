import 'package:flutter/material.dart';
import 'package:timeago/timeago.dart' as timeago;

import '../../domain/entities/message.dart';
import '../../../../core/theme/app_theme.dart';

/// Widget for displaying individual chat messages
class ChatMessageItem extends StatelessWidget {
  final Message message;
  final bool isMe;
  final bool showSenderInfo;
  final VoidCallback? onMessageTap;
  final VoidCallback? onRetry;

  const ChatMessageItem({
    super.key,
    required this.message,
    required this.isMe,
    this.showSenderInfo = true,
    this.onMessageTap,
    this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onMessageTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisAlignment: isMe ? MainAxisAlignment.end : MainAxisAlignment.start,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (!isMe) ...[
              // Sender avatar
              CircleAvatar(
                radius: 16,
                backgroundColor: Theme.of(context).primaryColor,
                child: Text(
                  message.senderName.isNotEmpty 
                      ? message.senderName[0].toUpperCase()
                      : 'U',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    fontWeight: FontWeight.bold,
                  ),
                ),
              ),
              const SizedBox(width: 8),
            ],
            
            // Message bubble
            Flexible(
              child: Column(
                crossAxisAlignment: isMe 
                    ? CrossAxisAlignment.end 
                    : CrossAxisAlignment.start,
                children: [
                  // Sender name (for received messages)
                  if (!isMe && showSenderInfo) ...[
                    Padding(
                      padding: const EdgeInsets.only(left: 12, bottom: 4),
                      child: Text(
                        message.senderName,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Colors.grey[600],
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                  
                  // Message content
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 12,
                    ),
                    decoration: BoxDecoration(
                      color: isMe 
                          ? Theme.of(context).primaryColor
                          : Theme.of(context).colorScheme.surface,
                      borderRadius: BorderRadius.circular(20).copyWith(
                        bottomLeft: isMe 
                            ? const Radius.circular(20)
                            : const Radius.circular(4),
                        bottomRight: isMe 
                            ? const Radius.circular(4)
                            : const Radius.circular(20),
                      ),
                      border: !isMe 
                          ? Border.all(color: Theme.of(context).dividerColor)
                          : null,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        // Message text
                        Text(
                          message.content,
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: isMe 
                                ? Colors.white
                                : Theme.of(context).textTheme.bodyMedium?.color,
                          ),
                        ),
                        
                        // Attachments
                        if (message.hasAttachments) ...[
                          const SizedBox(height: 8),
                          ...message.attachments.map((attachment) =>
                            _buildAttachment(context, attachment),
                          ),
                        ],
                      ],
                    ),
                  ),
                  
                  // Message status and timestamp
                  Padding(
                    padding: const EdgeInsets.only(top: 4, left: 12, right: 12),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          timeago.format(message.createdAt, locale: 'en_short'),
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: Colors.grey[500],
                            fontSize: 11,
                          ),
                        ),
                        
                        if (isMe) ...[
                          const SizedBox(width: 4),
                          _buildMessageStatusIcon(context),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            
            if (isMe) const SizedBox(width: 40),
          ],
        ),
      ),
    );
  }

  /// Build message status icon
  Widget _buildMessageStatusIcon(BuildContext context) {
    IconData icon;
    Color color;
    
    switch (message.status) {
      case MessageStatus.sending:
        icon = Icons.access_time;
        color = Colors.grey;
        break;
      case MessageStatus.sent:
        icon = Icons.check;
        color = Colors.grey;
        break;
      case MessageStatus.delivered:
        icon = Icons.done_all;
        color = Colors.grey;
        break;
      case MessageStatus.read:
        icon = Icons.done_all;
        color = Theme.of(context).primaryColor;
        break;
      case MessageStatus.failed:
        icon = Icons.error_outline;
        color = AppTheme.errorColor;
        break;
    }
    
    return GestureDetector(
      onTap: message.status == MessageStatus.failed ? onRetry : null,
      child: Icon(
        icon,
        size: 12,
        color: color,
      ),
    );
  }

  /// Build attachment widget
  Widget _buildAttachment(BuildContext context, MessageAttachment attachment) {
    if (attachment.mimeType.startsWith('image/')) {
      return Container(
        margin: const EdgeInsets.only(top: 4),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: Image.network(
            attachment.url,
            width: 200,
            height: 150,
            fit: BoxFit.cover,
            errorBuilder: (context, error, stackTrace) => Container(
              width: 200,
              height: 150,
              color: Colors.grey[300],
              child: const Icon(Icons.broken_image),
            ),
          ),
        ),
      );
    }
    
    // File attachment
    return Container(
      margin: const EdgeInsets.only(top: 4),
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: isMe 
            ? Colors.white.withOpacity(0.2)
            : Colors.grey[100],
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.attach_file,
            size: 16,
            color: isMe ? Colors.white : Colors.grey[600],
          ),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              attachment.name,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: isMe ? Colors.white : Colors.grey[600],
              ),
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ],
      ),
    );
  }
}
