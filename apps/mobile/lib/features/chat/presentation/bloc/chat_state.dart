part of 'chat_bloc.dart';

/// Base class for chat states
abstract class ChatState extends Equatable {
  const ChatState();

  @override
  List<Object?> get props => [];
}

/// Initial state
class ChatInitial extends ChatState {
  const ChatInitial();
}

/// Loading state
class ChatLoading extends ChatState {
  const ChatLoading();
}

/// Loaded state with messages
class ChatMessagesLoaded extends ChatState {
  final List<Message> messages;
  final bool isTyping;
  final bool hasReachedMax;

  const ChatMessagesLoaded({
    required this.messages,
    required this.isTyping,
    required this.hasReachedMax,
  });

  @override
  List<Object> get props => [messages, isTyping, hasReachedMax];
}

/// Message sent successfully
class ChatMessageSent extends ChatState {
  const ChatMessageSent();
}

/// Error state
class ChatError extends ChatState {
  final String message;

  const ChatError({required this.message});

  @override
  List<Object> get props => [message];
}
