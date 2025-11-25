import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'dart:io';

import '../../domain/entities/message.dart';
import '../../../../core/utils/logger.dart';

part 'chat_event.dart';
part 'chat_state.dart';

/// BLoC for managing chat functionality
class ChatBloc extends Bloc<ChatEvent, ChatState> {
  ChatBloc() : super(ChatInitial()) {
    on<ChatLoadRequested>(_onLoadRequested);
    on<ChatLoadMoreRequested>(_onLoadMoreRequested);
    on<ChatSendMessageRequested>(_onSendMessageRequested);
    on<ChatRetryMessageRequested>(_onRetryMessageRequested);
    on<ChatDeleteMessageRequested>(_onDeleteMessageRequested);
  }

  /// Handle chat load
  Future<void> _onLoadRequested(
    ChatLoadRequested event,
    Emitter<ChatState> emit,
  ) async {
    try {
      Logger.bloc('ChatBloc', 'ChatLoadRequested', state: event.ticketId);
      emit(ChatLoading());

      // Simulate API call
      await Future.delayed(const Duration(seconds: 1));
      
      final messages = _generateDemoMessages(event.ticketId);
      
      emit(ChatMessagesLoaded(
        messages: messages,
        isTyping: false,
        hasReachedMax: false,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error loading chat: $error', stackTrace: stackTrace);
      emit(ChatError(message: 'Failed to load chat messages'));
    }
  }

  /// Handle load more messages
  Future<void> _onLoadMoreRequested(
    ChatLoadMoreRequested event,
    Emitter<ChatState> emit,
  ) async {
    try {
      Logger.bloc('ChatBloc', 'ChatLoadMoreRequested', state: event.ticketId);
      
      final currentState = state;
      if (currentState is! ChatMessagesLoaded || currentState.hasReachedMax) {
        return;
      }

      // Simulate API call
      await Future.delayed(const Duration(milliseconds: 500));
      
      // For demo, we'll just mark as reached max
      emit(ChatMessagesLoaded(
        messages: currentState.messages,
        isTyping: currentState.isTyping,
        hasReachedMax: true,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error loading more messages: $error', stackTrace: stackTrace);
    }
  }

  /// Handle send message
  Future<void> _onSendMessageRequested(
    ChatSendMessageRequested event,
    Emitter<ChatState> emit,
  ) async {
    try {
      Logger.bloc('ChatBloc', 'ChatSendMessageRequested', state: event.content);
      
      final currentState = state;
      if (currentState is! ChatMessagesLoaded) return;

      // Create optimistic message
      final tempMessage = Message(
        id: 'temp_${DateTime.now().millisecondsSinceEpoch}',
        ticketId: event.ticketId,
        senderId: event.senderId,
        senderName: event.senderName,
        content: event.content,
        type: MessageType.text,
        status: MessageStatus.sending,
        createdAt: DateTime.now(),
      );

      // Add optimistic message
      emit(ChatMessagesLoaded(
        messages: [...currentState.messages, tempMessage],
        isTyping: false,
        hasReachedMax: currentState.hasReachedMax,
      ));

      // Simulate API call
      await Future.delayed(const Duration(seconds: 1));

      // Update with sent message
      final sentMessage = tempMessage.copyWith(
        id: 'msg_${DateTime.now().millisecondsSinceEpoch}',
        status: MessageStatus.sent,
      );

      final updatedMessages = currentState.messages
          .where((msg) => msg.id != tempMessage.id)
          .toList();
      updatedMessages.add(sentMessage);

      emit(ChatMessageSent());
      emit(ChatMessagesLoaded(
        messages: updatedMessages,
        isTyping: false,
        hasReachedMax: currentState.hasReachedMax,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error sending message: $error', stackTrace: stackTrace);
      emit(ChatError(message: 'Failed to send message'));
    }
  }

  /// Handle retry message
  Future<void> _onRetryMessageRequested(
    ChatRetryMessageRequested event,
    Emitter<ChatState> emit,
  ) async {
    try {
      Logger.bloc('ChatBloc', 'ChatRetryMessageRequested', state: event.message.id);
      
      final currentState = state;
      if (currentState is! ChatMessagesLoaded) return;

      // Update message status to sending
      final updatedMessages = currentState.messages.map((msg) {
        if (msg.id == event.message.id) {
          return msg.copyWith(status: MessageStatus.sending);
        }
        return msg;
      }).toList();

      emit(ChatMessagesLoaded(
        messages: updatedMessages,
        isTyping: currentState.isTyping,
        hasReachedMax: currentState.hasReachedMax,
      ));

      // Simulate API retry
      await Future.delayed(const Duration(seconds: 1));

      // Update to sent
      final retryMessages = updatedMessages.map((msg) {
        if (msg.id == event.message.id) {
          return msg.copyWith(status: MessageStatus.sent);
        }
        return msg;
      }).toList();

      emit(ChatMessagesLoaded(
        messages: retryMessages,
        isTyping: currentState.isTyping,
        hasReachedMax: currentState.hasReachedMax,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error retrying message: $error', stackTrace: stackTrace);
    }
  }

  /// Handle delete message
  Future<void> _onDeleteMessageRequested(
    ChatDeleteMessageRequested event,
    Emitter<ChatState> emit,
  ) async {
    try {
      Logger.bloc('ChatBloc', 'ChatDeleteMessageRequested', state: event.messageId);
      
      final currentState = state;
      if (currentState is! ChatMessagesLoaded) return;

      // Remove message from list
      final updatedMessages = currentState.messages
          .where((msg) => msg.id != event.messageId)
          .toList();

      emit(ChatMessagesLoaded(
        messages: updatedMessages,
        isTyping: currentState.isTyping,
        hasReachedMax: currentState.hasReachedMax,
      ));
    } catch (error, stackTrace) {
      Logger.error('Error deleting message: $error', stackTrace: stackTrace);
    }
  }

  /// Generate demo messages for development
  List<Message> _generateDemoMessages(String ticketId) {
    final now = DateTime.now();
    
    return [
      Message(
        id: 'msg_1',
        ticketId: ticketId,
        senderId: 'customer_1',
        senderName: 'John Doe',
        content: 'Hi, I\'m having issues with the mobile app login. It keeps crashing when I try to sign in.',
        type: MessageType.text,
        status: MessageStatus.read,
        createdAt: now.subtract(const Duration(hours: 2)),
      ),
      Message(
        id: 'msg_2',
        ticketId: ticketId,
        senderId: 'agent_1',
        senderName: 'Sarah Johnson',
        content: 'Hello John! I\'m sorry to hear you\'re experiencing login issues. Can you please tell me which device and OS version you\'re using?',
        type: MessageType.text,
        status: MessageStatus.read,
        createdAt: now.subtract(const Duration(hours: 1, minutes: 45)),
      ),
      Message(
        id: 'msg_3',
        ticketId: ticketId,
        senderId: 'customer_1',
        senderName: 'John Doe',
        content: 'I\'m using an iPhone 12 Pro with iOS 16.2. The app version is 2.1.0.',
        type: MessageType.text,
        status: MessageStatus.read,
        createdAt: now.subtract(const Duration(hours: 1, minutes: 30)),
      ),
      Message(
        id: 'msg_4',
        ticketId: ticketId,
        senderId: 'agent_1',
        senderName: 'Sarah Johnson',
        content: 'Thank you for that information. There was a known issue with version 2.1.0 on iOS 16.2. Please try updating to version 2.1.1 from the App Store and let me know if the issue persists.',
        type: MessageType.text,
        status: MessageStatus.read,
        createdAt: now.subtract(const Duration(hours: 1, minutes: 15)),
      ),
      Message(
        id: 'msg_5',
        ticketId: ticketId,
        senderId: 'customer_1',
        senderName: 'John Doe',
        content: 'Great! The update fixed the issue. Thank you so much for your help!',
        type: MessageType.text,
        status: MessageStatus.read,
        createdAt: now.subtract(const Duration(minutes: 30)),
      ),
    ];
  }
}
