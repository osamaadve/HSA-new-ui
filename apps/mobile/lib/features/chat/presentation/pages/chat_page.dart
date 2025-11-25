import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:io';

import '../bloc/chat_bloc.dart';
import '../widgets/chat_message_item.dart';
import '../widgets/message_input_widget.dart';
import '../widgets/typing_indicator.dart';
import '../widgets/file_message_widget.dart';
import '../../domain/entities/message.dart';
import '../../../auth/presentation/bloc/auth_bloc.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/config/app_config.dart';

/// Real-time chat page for ticket conversations
class ChatPage extends StatefulWidget {
  final String ticketId;
  final String? ticketTitle;

  const ChatPage({
    super.key,
    required this.ticketId,
    this.ticketTitle,
  });

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> with TickerProviderStateMixin {
  final ScrollController _scrollController = ScrollController();
  final TextEditingController _messageController = TextEditingController();
  final FocusNode _messageFocusNode = FocusNode();
  
  bool _isComposing = false;
  bool _showScrollToBottom = false;
  List<File> _attachments = [];

  @override
  void initState() {
    super.initState();
    
    // Load chat messages
    context.read<ChatBloc>().add(
      ChatLoadRequested(ticketId: widget.ticketId),
    );
    
    // Setup scroll listener
    _scrollController.addListener(_onScroll);
    
    // Setup message controller listener
    _messageController.addListener(() {
      setState(() {
        _isComposing = _messageController.text.trim().isNotEmpty;
      });
    });
  }

  @override
  void dispose() {
    _scrollController.dispose();
    _messageController.dispose();
    _messageFocusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.ticketTitle ?? 'Chat'),
            Text(
              'Ticket #${widget.ticketId.substring(0, 8)}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: _showChatOptions,
            icon: const Icon(Icons.more_vert),
          ),
        ],
      ),
      
      body: BlocConsumer<ChatBloc, ChatState>(
        listener: (context, state) {
          if (state is ChatError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: AppTheme.errorColor,
                behavior: SnackBarBehavior.floating,
              ),
            );
          } else if (state is ChatMessageSent) {
            _messageController.clear();
            setState(() {
              _attachments.clear();
              _isComposing = false;
            });
            _scrollToBottom();
          } else if (state is ChatMessagesLoaded && state.messages.isNotEmpty) {
            // Auto-scroll to bottom when messages are first loaded
            WidgetsBinding.instance.addPostFrameCallback((_) {
              _scrollToBottom();
            });
          }
        },
        builder: (context, state) {
          if (state is ChatLoading) {
            return const Center(
              child: CircularProgressIndicator(),
            );
          }
          
          final messages = state is ChatMessagesLoaded ? state.messages : <Message>[];
          final isTyping = state is ChatMessagesLoaded ? state.isTyping : false;
          
          return Column(
            children: [
              // Messages list
              Expanded(
                child: Stack(
                  children: [
                    ListView.builder(
                      controller: _scrollController,
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      itemCount: messages.length + (isTyping ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (index == messages.length && isTyping) {
                          return const TypingIndicator();
                        }
                        
                        final message = messages[index];
                        final isMe = message.senderId == context.read<AuthBloc>().currentUser?.id;
                        final showTimestamp = _shouldShowTimestamp(messages, index);
                        
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Column(
                            children: [
                              if (showTimestamp)
                                _buildTimestampDivider(message.createdAt),
                              
                              ChatMessageItem(
                                message: message,
                                isMe: isMe,
                                showSenderInfo: !isMe,
                                onMessageTap: () => _showMessageOptions(message),
                                onRetry: () => _retryMessage(message),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                    
                    // Scroll to bottom button
                    if (_showScrollToBottom)
                      Positioned(
                        bottom: 16,
                        right: 16,
                        child: FloatingActionButton.small(
                          onPressed: _scrollToBottom,
                          backgroundColor: Theme.of(context).colorScheme.surface,
                          child: const Icon(Icons.keyboard_arrow_down),
                        ),
                      ),
                  ],
                ),
              ),
              
              // Message input
              Container(
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surface,
                  border: Border(
                    top: BorderSide(color: Theme.of(context).dividerColor),
                  ),
                ),
                child: Column(
                  children: [
                    // File attachments preview
                    if (_attachments.isNotEmpty)
                      _buildAttachmentsPreview(),
                    
                    // Message input bar
                    MessageInputWidget(
                      controller: _messageController,
                      focusNode: _messageFocusNode,
                      isComposing: _isComposing,
                      onSend: _sendMessage,
                      onAttachFile: _showAttachmentOptions,
                    ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  /// Build timestamp divider
  Widget _buildTimestampDivider(DateTime timestamp) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final messageDate = DateTime(timestamp.year, timestamp.month, timestamp.day);
    
    String label;
    if (messageDate == today) {
      label = 'Today';
    } else if (messageDate == today.subtract(const Duration(days: 1))) {
      label = 'Yesterday';
    } else {
      label = '${timestamp.day}/${timestamp.month}/${timestamp.year}';
    }
    
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 16),
      child: Row(
        children: [
          const Expanded(child: Divider()),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(
              label,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Colors.grey[600],
              ),
            ),
          ),
          const Expanded(child: Divider()),
        ],
      ),
    );
  }

  /// Build attachments preview
  Widget _buildAttachmentsPreview() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                'Attachments (${_attachments.length})',
                style: Theme.of(context).textTheme.labelMedium,
              ),
              const Spacer(),
              IconButton(
                onPressed: () {
                  setState(() {
                    _attachments.clear();
                  });
                },
                icon: const Icon(Icons.close),
                iconSize: 20,
              ),
            ],
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 80,
            child: ListView.builder(
              scrollDirection: Axis.horizontal,
              itemCount: _attachments.length,
              itemBuilder: (context, index) {
                final file = _attachments[index];
                
                return Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: Stack(
                    children: [
                      Container(
                        width: 80,
                        height: 80,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(8),
                          image: DecorationImage(
                            image: FileImage(file),
                            fit: BoxFit.cover,
                          ),
                        ),
                      ),
                      Positioned(
                        top: 4,
                        right: 4,
                        child: GestureDetector(
                          onTap: () {
                            setState(() {
                              _attachments.removeAt(index);
                            });
                          },
                          child: Container(
                            padding: const EdgeInsets.all(4),
                            decoration: const BoxDecoration(
                              color: Colors.black54,
                              shape: BoxShape.circle,
                            ),
                            child: const Icon(
                              Icons.close,
                              color: Colors.white,
                              size: 16,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  /// Determine if timestamp should be shown
  bool _shouldShowTimestamp(List<Message> messages, int index) {
    if (index == 0) return true;
    
    final currentMessage = messages[index];
    final previousMessage = messages[index - 1];
    
    final timeDifference = currentMessage.createdAt.difference(previousMessage.createdAt);
    return timeDifference.inMinutes > 30; // Show timestamp if more than 30 minutes apart
  }

  /// Handle scroll events
  void _onScroll() {
    final isAtBottom = _scrollController.position.pixels >= 
                      _scrollController.position.maxScrollExtent - 100;
    
    if (_showScrollToBottom != !isAtBottom) {
      setState(() {
        _showScrollToBottom = !isAtBottom;
      });
    }
    
    // Load more messages when scrolled to top
    if (_scrollController.position.pixels == 0) {
      context.read<ChatBloc>().add(
        ChatLoadMoreRequested(ticketId: widget.ticketId),
      );
    }
  }

  /// Scroll to bottom of chat
  void _scrollToBottom() {
    if (_scrollController.hasClients) {
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOut,
      );
    }
  }

  /// Send message
  void _sendMessage() {
    final text = _messageController.text.trim();
    if (text.isEmpty && _attachments.isEmpty) return;
    
    final currentUser = context.read<AuthBloc>().currentUser;
    if (currentUser == null) return;
    
    context.read<ChatBloc>().add(
      ChatSendMessageRequested(
        ticketId: widget.ticketId,
        content: text,
        senderId: currentUser.id,
        senderName: currentUser.displayName,
        attachments: List.from(_attachments),
      ),
    );
  }

  /// Show attachment options
  void _showAttachmentOptions() {
    showModalBottomSheet(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt),
              title: const Text('Camera'),
              onTap: () {
                Navigator.of(context).pop();
                _pickImage(ImageSource.camera);
              },
            ),
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Photo Library'),
              onTap: () {
                Navigator.of(context).pop();
                _pickImage(ImageSource.gallery);
              },
            ),
            ListTile(
              leading: const Icon(Icons.attach_file),
              title: const Text('Document'),
              onTap: () {
                Navigator.of(context).pop();
                _pickDocument();
              },
            ),
          ],
        ),
      ),
    );
  }

  /// Pick image from source
  Future<void> _pickImage(ImageSource source) async {
    final picker = ImagePicker();
    final pickedFile = await picker.pickImage(source: source);
    
    if (pickedFile != null) {
      final file = File(pickedFile.path);
      
      // Check file size
      final fileSizeInBytes = await file.length();
      final fileSizeInMB = fileSizeInBytes / (1024 * 1024);
      
      if (fileSizeInMB > AppConfig.maxFileUploadSizeMB) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('File size exceeds ${AppConfig.maxFileUploadSizeMB}MB limit'),
            backgroundColor: AppTheme.warningColor,
          ),
        );
        return;
      }
      
      setState(() {
        _attachments.add(file);
      });
    }
  }

  /// Pick document
  Future<void> _pickDocument() async {
    // TODO: Implement document picker
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Document picker not yet implemented')),
    );
  }

  /// Show message options
  void _showMessageOptions(Message message) {
    final currentUser = context.read<AuthBloc>().currentUser;
    final isMyMessage = message.senderId == currentUser?.id;
    
    showModalBottomSheet(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.copy),
              title: const Text('Copy Text'),
              onTap: () {
                Navigator.of(context).pop();
                // TODO: Copy to clipboard
              },
            ),
            if (isMyMessage) ...[
              ListTile(
                leading: const Icon(Icons.edit),
                title: const Text('Edit'),
                onTap: () {
                  Navigator.of(context).pop();
                  _editMessage(message);
                },
              ),
              ListTile(
                leading: const Icon(Icons.delete),
                title: const Text('Delete'),
                onTap: () {
                  Navigator.of(context).pop();
                  _deleteMessage(message);
                },
              ),
            ],
            ListTile(
              leading: const Icon(Icons.reply),
              title: const Text('Reply'),
              onTap: () {
                Navigator.of(context).pop();
                _replyToMessage(message);
              },
            ),
          ],
        ),
      ),
    );
  }

  /// Show chat options
  void _showChatOptions() {
    showModalBottomSheet(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            ListTile(
              leading: const Icon(Icons.refresh),
              title: const Text('Refresh'),
              onTap: () {
                Navigator.of(context).pop();
                context.read<ChatBloc>().add(
                  ChatLoadRequested(ticketId: widget.ticketId),
                );
              },
            ),
            ListTile(
              leading: const Icon(Icons.search),
              title: const Text('Search Messages'),
              onTap: () {
                Navigator.of(context).pop();
                // TODO: Implement search
              },
            ),
            ListTile(
              leading: const Icon(Icons.info),
              title: const Text('Chat Info'),
              onTap: () {
                Navigator.of(context).pop();
                // TODO: Show chat info
              },
            ),
          ],
        ),
      ),
    );
  }

  /// Retry sending message
  void _retryMessage(Message message) {
    context.read<ChatBloc>().add(
      ChatRetryMessageRequested(message: message),
    );
  }

  /// Edit message
  void _editMessage(Message message) {
    // TODO: Implement message editing
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Message editing not yet implemented')),
    );
  }

  /// Delete message
  void _deleteMessage(Message message) {
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete Message'),
        content: const Text('Are you sure you want to delete this message?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
              context.read<ChatBloc>().add(
                ChatDeleteMessageRequested(messageId: message.id),
              );
            },
            child: const Text('Delete'),
          ),
        ],
      ),
    );
  }

  /// Reply to message
  void _replyToMessage(Message message) {
    // TODO: Implement message reply
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Message reply not yet implemented')),
    );
  }
}
