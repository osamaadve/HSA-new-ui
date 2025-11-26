// =====================================================
// HSA FLUTTER INVITATION REGISTRATION PAGE
// =====================================================
// Flutter page for invitation-based user registration
// =====================================================

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../domain/entities/invitation.dart';
import '../bloc/auth_bloc.dart';
import '../widgets/registration_form.dart';
import '../widgets/invitation_validator.dart';
import '../../../../core/widgets/loading_overlay.dart';
import '../../../../core/widgets/error_banner.dart';

class InvitationRegistrationPage extends StatefulWidget {
  final String? invitationCode;
  final String? email;

  const InvitationRegistrationPage({
    Key? key,
    this.invitationCode,
    this.email,
  }) : super(key: key);

  @override
  State<InvitationRegistrationPage> createState() => _InvitationRegistrationPageState();
}

class _InvitationRegistrationPageState extends State<InvitationRegistrationPage> {
  final _pageController = PageController();
  int _currentStep = 0;
  
  Invitation? _validatedInvitation;
  String? _validationError;
  
  // Form controllers
  final _invitationCodeController = TextEditingController();
  final _emailController = TextEditingController();
  final _nameController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();

  @override
  void initState() {
    super.initState();
    
    // Pre-fill from parameters
    if (widget.invitationCode != null) {
      _invitationCodeController.text = widget.invitationCode!;
    }
    if (widget.email != null) {
      _emailController.text = widget.email!;
    }
  }

  @override
  void dispose() {
    _pageController.dispose();
    _invitationCodeController.dispose();
    _emailController.dispose();
    _nameController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    super.dispose();
  }

  void _nextStep() {
    if (_currentStep < 1) {
      setState(() {
        _currentStep++;
      });
      _pageController.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  void _previousStep() {
    if (_currentStep > 0) {
      setState(() {
        _currentStep--;
      });
      _pageController.previousPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeInOut,
      );
    }
  }

  void _onInvitationValidated(Invitation invitation) {
    setState(() {
      _validatedInvitation = invitation;
      _validationError = null;
    });
    _nextStep();
  }

  void _onValidationError(String error) {
    setState(() {
      _validationError = error;
      _validatedInvitation = null;
    });
  }

  void _submitRegistration() {
    if (_validatedInvitation == null) return;

    context.read<AuthBloc>().add(AuthRegisterWithInvitation(
      invitationCode: _invitationCodeController.text.trim(),
      email: _emailController.text.trim(),
      name: _nameController.text.trim(),
      password: _passwordController.text,
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Complete Registration'),
        leading: _currentStep > 0
            ? IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: _previousStep,
              )
            : IconButton(
                icon: const Icon(Icons.close),
                onPressed: () => context.pop(),
              ),
      ),
      body: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthRegistrationSuccess) {
            // Navigate to success page or login
            context.go('/auth/registration-success');
          } else if (state is AuthError) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(state.message),
                backgroundColor: Colors.red,
              ),
            );
          }
        },
        child: BlocBuilder<AuthBloc, AuthState>(
          builder: (context, state) {
            return LoadingOverlay(
              isLoading: state is AuthLoading,
              child: Column(
                children: [
                  // Progress Indicator
                  _buildProgressIndicator(),
                  
                  // Error Banner
                  if (_validationError != null)
                    ErrorBanner(
                      message: _validationError!,
                      onDismiss: () => setState(() => _validationError = null),
                    ),
                  
                  // Page View
                  Expanded(
                    child: PageView(
                      controller: _pageController,
                      physics: const NeverScrollableScrollPhysics(),
                      children: [
                        _buildInvitationValidationStep(),
                        _buildRegistrationFormStep(),
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _buildProgressIndicator() {
    return Container(
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          _buildStepIndicator(0, 'Validate Invitation'),
          Expanded(
            child: Container(
              height: 2,
              color: _currentStep > 0 ? Colors.blue : Colors.grey[300],
            ),
          ),
          _buildStepIndicator(1, 'Complete Registration'),
        ],
      ),
    );
  }

  Widget _buildStepIndicator(int step, String label) {
    final isActive = _currentStep >= step;
    final isCompleted = _currentStep > step;

    return Column(
      children: [
        Container(
          width: 32,
          height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: isActive ? Colors.blue : Colors.grey[300],
          ),
          child: Center(
            child: isCompleted
                ? const Icon(Icons.check, color: Colors.white, size: 16)
                : Text(
                    '${step + 1}',
                    style: TextStyle(
                      color: isActive ? Colors.white : Colors.grey[600],
                      fontWeight: FontWeight.bold,
                    ),
                  ),
          ),
        ),
        const SizedBox(height: 8),
        Text(
          label,
          style: TextStyle(
            fontSize: 12,
            color: isActive ? Colors.blue : Colors.grey[600],
            fontWeight: isActive ? FontWeight.bold : FontWeight.normal,
          ),
        ),
      ],
    );
  }

  Widget _buildInvitationValidationStep() {
    return InvitationValidator(
      invitationCodeController: _invitationCodeController,
      emailController: _emailController,
      onValidationSuccess: _onInvitationValidated,
      onValidationError: _onValidationError,
      initialCode: widget.invitationCode,
      initialEmail: widget.email,
    );
  }

  Widget _buildRegistrationFormStep() {
    return RegistrationForm(
      invitation: _validatedInvitation,
      nameController: _nameController,
      passwordController: _passwordController,
      confirmPasswordController: _confirmPasswordController,
      onSubmit: _submitRegistration,
      email: _emailController.text,
    );
  }
}

// =====================================================
// INVITATION ENTITY
// =====================================================

class Invitation {
  final String tenantId;
  final String tenantName;
  final String schemaName;
  final String role;
  final String email;
  final String invitationCode;

  const Invitation({
    required this.tenantId,
    required this.tenantName,
    required this.schemaName,
    required this.role,
    required this.email,
    required this.invitationCode,
  });

  factory Invitation.fromJson(Map<String, dynamic> json) {
    return Invitation(
      tenantId: json['tenant']['id'] ?? '',
      tenantName: json['tenant']['name'] ?? '',
      schemaName: json['tenant']['schema_name'] ?? '',
      role: json['role'] ?? 'customer',
      email: json['email'] ?? '',
      invitationCode: json['invitation_code'] ?? '',
    );
  }

  String get roleDisplayName {
    switch (role) {
      case 'system_admin':
        return 'System Administrator';
      case 'support_manager':
        return 'Support Manager';
      case 'support_agent':
        return 'Support Agent';
      case 'customer':
        return 'Customer';
      default:
        return role;
    }
  }
}

// =====================================================
// AUTH BLOC EVENTS
// =====================================================

abstract class AuthEvent {}

class AuthRegisterWithInvitation extends AuthEvent {
  final String invitationCode;
  final String email;
  final String name;
  final String password;

  AuthRegisterWithInvitation({
    required this.invitationCode,
    required this.email,
    required this.name,
    required this.password,
  });
}

class AuthValidateInvitation extends AuthEvent {
  final String invitationCode;
  final String email;

  AuthValidateInvitation({
    required this.invitationCode,
    required this.email,
  });
}

// =====================================================
// AUTH BLOC STATES
// =====================================================

abstract class AuthState {}

class AuthInitial extends AuthState {}

class AuthLoading extends AuthState {}

class AuthRegistrationSuccess extends AuthState {
  final Map<String, dynamic> userData;

  AuthRegistrationSuccess({required this.userData});
}

class AuthInvitationValidated extends AuthState {
  final Invitation invitation;

  AuthInvitationValidated({required this.invitation});
}

class AuthError extends AuthState {
  final String message;

  AuthError({required this.message});
}
