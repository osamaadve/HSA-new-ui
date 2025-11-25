import 'package:flutter/material.dart';

/// Widget for message input with send button
class MessageInputWidget extends StatelessWidget {
  final TextEditingController controller;
  final FocusNode focusNode;
  final bool isComposing;
  final VoidCallback onSend;
  final VoidCallback onAttachFile;

  const MessageInputWidget({
    super.key,
    required this.controller,
    required this.focusNode,
    required this.isComposing,
    required this.onSend,
    required this.onAttachFile,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          // Attachment button
          IconButton(
            onPressed: onAttachFile,
            icon: const Icon(Icons.attach_file),
            tooltip: 'Attach File',
          ),
          
          // Message input
          Expanded(
            child: Container(
              decoration: BoxDecoration(
                color: Theme.of(context).colorScheme.surface,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: Theme.of(context).dividerColor),
              ),
              child: TextField(
                controller: controller,
                focusNode: focusNode,
                decoration: const InputDecoration(
                  hintText: 'Type a message...',
                  border: InputBorder.none,
                  contentPadding: EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                ),
                maxLines: null,
                textCapitalization: TextCapitalization.sentences,
                onSubmitted: (_) {
                  if (isComposing) {
                    onSend();
                  }
                },
              ),
            ),
          ),
          
          const SizedBox(width: 8),
          
          // Send button
          Container(
            decoration: BoxDecoration(
              color: isComposing 
                  ? Theme.of(context).primaryColor
                  : Colors.grey[300],
              shape: BoxShape.circle,
            ),
            child: IconButton(
              onPressed: isComposing ? onSend : null,
              icon: Icon(
                Icons.send,
                color: isComposing 
                    ? Colors.white
                    : Colors.grey[600],
              ),
              tooltip: 'Send Message',
            ),
          ),
        ],
      ),
    );
  }
}
