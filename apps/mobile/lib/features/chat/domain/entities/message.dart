import 'package:equatable/equatable.dart';

/// Message entity for chat conversations
class Message extends Equatable {
  final String id;
  final String ticketId;
  final String senderId;
  final String senderName;
  final String? senderAvatar;
  final String content;
  final MessageType type;
  final MessageStatus status;
  final DateTime createdAt;
  final DateTime? updatedAt;
  final DateTime? readAt;
  final List<MessageAttachment> attachments;
  final String? replyToId;
  final Map<String, dynamic>? metadata;

  const Message({
    required this.id,
    required this.ticketId,
    required this.senderId,
    required this.senderName,
    this.senderAvatar,
    required this.content,
    this.type = MessageType.text,
    this.status = MessageStatus.sent,
    required this.createdAt,
    this.updatedAt,
    this.readAt,
    this.attachments = const [],
    this.replyToId,
    this.metadata,
  });

  /// Check if message is from system
  bool get isSystem => type == MessageType.system;

  /// Check if message is read
  bool get isRead => readAt != null;

  /// Check if message has attachments
  bool get hasAttachments => attachments.isNotEmpty;

  /// Copy with method for immutability
  Message copyWith({
    String? id,
    String? ticketId,
    String? senderId,
    String? senderName,
    String? senderAvatar,
    String? content,
    MessageType? type,
    MessageStatus? status,
    DateTime? createdAt,
    DateTime? updatedAt,
    DateTime? readAt,
    List<MessageAttachment>? attachments,
    String? replyToId,
    Map<String, dynamic>? metadata,
  }) {
    return Message(
      id: id ?? this.id,
      ticketId: ticketId ?? this.ticketId,
      senderId: senderId ?? this.senderId,
      senderName: senderName ?? this.senderName,
      senderAvatar: senderAvatar ?? this.senderAvatar,
      content: content ?? this.content,
      type: type ?? this.type,
      status: status ?? this.status,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      readAt: readAt ?? this.readAt,
      attachments: attachments ?? this.attachments,
      replyToId: replyToId ?? this.replyToId,
      metadata: metadata ?? this.metadata,
    );
  }

  @override
  List<Object?> get props => [
        id,
        ticketId,
        senderId,
        senderName,
        senderAvatar,
        content,
        type,
        status,
        createdAt,
        updatedAt,
        readAt,
        attachments,
        replyToId,
        metadata,
      ];
}

/// Message type enumeration
enum MessageType {
  text,
  image,
  file,
  system,
}

/// Message status enumeration
enum MessageStatus {
  sending,
  sent,
  delivered,
  read,
  failed,
}

/// Message attachment entity
class MessageAttachment extends Equatable {
  final String id;
  final String name;
  final String url;
  final String mimeType;
  final int size;
  final String? thumbnailUrl;

  const MessageAttachment({
    required this.id,
    required this.name,
    required this.url,
    required this.mimeType,
    required this.size,
    this.thumbnailUrl,
  });

  @override
  List<Object?> get props => [id, name, url, mimeType, size, thumbnailUrl];
}
