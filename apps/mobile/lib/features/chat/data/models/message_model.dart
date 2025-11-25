import '../../domain/entities/message.dart';

/// Message model for data layer
class MessageModel extends Message {
  const MessageModel({
    required super.id,
    required super.text,
    required super.senderId,
    required super.senderName,
    super.senderAvatar,
    super.ticketId,
    super.attachments,
    super.isFromAgent,
    super.status,
    super.metadata,
    required super.createdAt,
    required super.updatedAt,
  });

  /// Create from JSON
  factory MessageModel.fromJson(Map<String, dynamic> json) {
    return MessageModel(
      id: json['id'] as String,
      text: json['text'] as String,
      senderId: json['sender_id'] as String,
      senderName: json['sender_name'] as String,
      senderAvatar: json['sender_avatar'] as String?,
      ticketId: json['ticket_id'] as String?,
      attachments: (json['attachments'] as List<dynamic>?)
          ?.map((data) => MessageAttachment.fromJson(data as Map<String, dynamic>))
          .toList() ?? [],
      isFromAgent: json['is_from_agent'] as bool? ?? false,
      status: json['status'] as String? ?? 'sent',
      metadata: json['metadata'] as Map<String, dynamic>?,
      createdAt: DateTime.parse(json['created_at'] as String),
      updatedAt: DateTime.parse(json['updated_at'] as String),
    );
  }

  /// Convert to JSON
  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'text': text,
      'sender_id': senderId,
      'sender_name': senderName,
      'sender_avatar': senderAvatar,
      'ticket_id': ticketId,
      'attachments': attachments.map((attachment) => attachment.toJson()).toList(),
      'is_from_agent': isFromAgent,
      'status': status,
      'metadata': metadata,
      'created_at': createdAt.toIso8601String(),
      'updated_at': updatedAt.toIso8601String(),
    };
  }

  /// Create from Message entity
  factory MessageModel.fromEntity(Message message) {
    return MessageModel(
      id: message.id,
      text: message.text,
      senderId: message.senderId,
      senderName: message.senderName,
      senderAvatar: message.senderAvatar,
      ticketId: message.ticketId,
      attachments: message.attachments,
      isFromAgent: message.isFromAgent,
      status: message.status,
      metadata: message.metadata,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
    );
  }

  /// Copy with method
  MessageModel copyWith({
    String? id,
    String? text,
    String? senderId,
    String? senderName,
    String? senderAvatar,
    String? ticketId,
    List<MessageAttachment>? attachments,
    bool? isFromAgent,
    String? status,
    Map<String, dynamic>? metadata,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return MessageModel(
      id: id ?? this.id,
      text: text ?? this.text,
      senderId: senderId ?? this.senderId,
      senderName: senderName ?? this.senderName,
      senderAvatar: senderAvatar ?? this.senderAvatar,
      ticketId: ticketId ?? this.ticketId,
      attachments: attachments ?? this.attachments,
      isFromAgent: isFromAgent ?? this.isFromAgent,
      status: status ?? this.status,
      metadata: metadata ?? this.metadata,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
