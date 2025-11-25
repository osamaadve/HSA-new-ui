part of 'chat_bloc.dart';

/// Base class for chat events
abstract class ChatEvent extends Equatable {
  const ChatEvent();

  @override
  List<Object?> get props => [];
}

/// Event to load chat messages
class ChatLoadRequested extends ChatEvent {
  final String ticketId;

  const ChatLoadRequested({required this.ticketId});

  @override
  List<Object> get props => [ticketId];
}

/// Event to load more chat messages (pagination)
class ChatLoadMoreRequested extends ChatEvent {
  final String ticketId;

  const ChatLoadMoreRequested({required this.ticketId});

  @override
  List<Object> get props => [ticketId];
}

/// Event to send a message
class ChatSendMessageRequested extends ChatEvent {
  final String ticketId;
  final String content;
  final String senderId;
  final String senderName;
  final List<File> attachments;

  const ChatSendMessageRequested({
    required this.ticketId,
    required this.content,
    required this.senderId,
    required this.senderName,
    this.attachments = const [],
  });

  @override
  List<Object> get props => [ticketId, content, senderId, senderName, attachments];
}

/// Event to retry sending a failed message
class ChatRetryMessageRequested extends ChatEvent {
  final Message message;

  const ChatRetryMessageRequested({required this.message});

  @override
  List<Object> get props => [message];
}

/// Event to delete a message
class ChatDeleteMessageRequested extends ChatEvent {
  final String messageId;

  const ChatDeleteMessageRequested({required this.messageId});

  @override
  List<Object> get props => [messageId];
}
