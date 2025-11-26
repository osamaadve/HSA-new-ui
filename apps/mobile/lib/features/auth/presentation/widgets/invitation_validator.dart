// =====================================================
// HSA FLUTTER INVITATION VALIDATOR WIDGET
// =====================================================
// Widget for validating invitation codes
// =====================================================

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:dio/dio.dart';

import '../pages/invitation_registration_page.dart';
import '../../../../core/middleware/auth_interceptor.dart';
import '../../../../core/utils/validators.dart';

class InvitationValidator extends StatefulWidget {
  final TextEditingController invitationCodeController;
  final TextEditingController emailController;
  final Function(Invitation) onValidationSuccess;
  final Function(String) onValidationError;
  final String? initialCode;
  final String? initialEmail;

  const InvitationValidator({
    Key? key,
    required this.invitationCodeController,
    required this.emailController,
    required this.onValidationSuccess,
    required this.onValidationError,
    this.initialCode,
    this.initialEmail,
  }) : super(key: key);

  @override
  State<InvitationValidator> createState() => _InvitationValidatorState();
}

class _InvitationValidatorState extends State<InvitationValidator> {
  final _formKey = GlobalKey<FormState>();
  bool _isValidating = false;
  bool _isValid = false;
  String? _validationMessage;

  @override
  void initState() {
    super.initState();
    
    // Set initial values
    if (widget.initialCode != null) {
      widget.invitationCodeController.text = widget.initialCode!;
    }
    if (widget.initialEmail != null) {
      widget.emailController.text = widget.initialEmail!;
    }
    
    // Auto-validate if both fields are pre-filled
    if (widget.initialCode != null && widget.initialEmail != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _validateInvitation();
      });
    }
  }

  Future<void> _validateInvitation() async {
    if (!_formKey.currentState!.validate()) {
      return;
    }

    setState(() {
      _isValidating = true;
      _isValid = false;
      _validationMessage = null;
    });

    try {
      final dio = ApiClient.instance;
      final response = await dio.get(
        '/api/auth/register/validate-invitation',
        queryParameters: {
          'code': widget.invitationCodeController.text.trim(),
          'email': widget.emailController.text.trim(),
        },
      );

      if (response.statusCode == 200) {
        final data = response.data;
        
        if (data['valid'] == true) {
          final invitation = Invitation.fromJson(data);
          setState(() {
            _isValid = true;
            _validationMessage = 'Invitation validated successfully!';
          });
          widget.onValidationSuccess(invitation);
        } else {
          setState(() {
            _isValid = false;
            _validationMessage = data['message'] ?? 'Invalid invitation';
          });
          widget.onValidationError(_validationMessage!);
        }
      } else {
        throw Exception('Validation failed');
      }
    } catch (error) {
      final errorMessage = _getErrorMessage(error);
      setState(() {
        _isValid = false;
        _validationMessage = errorMessage;
      });
      widget.onValidationError(errorMessage);
    } finally {
      setState(() {
        _isValidating = false;
      });
    }
  }

  String _getErrorMessage(dynamic error) {
    if (error is DioException) {
      if (error.response?.data != null && error.response!.data['error'] != null) {
        return error.response!.data['error'];
      }
      return 'Network error. Please try again.';
    }
    return 'Failed to validate invitation. Please try again.';
  }

  void _pasteFromClipboard() async {
    try {
      final clipboardData = await Clipboard.getData(Clipboard.kTextPlain);
      if (clipboardData?.text != null) {
        widget.invitationCodeController.text = clipboardData!.text!;
      }
    } catch (e) {
      // Handle clipboard error silently
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(24.0),
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header
            const Icon(
              Icons.mail_outline,
              size: 64,
              color: Colors.blue,
            ),
            const SizedBox(height: 24),
            
            Text(
              'Validate Your Invitation',
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.bold,
                textAlign: TextAlign.center,
              ),
            ),
            
            const SizedBox(height: 8),
            
            Text(
              'Enter your invitation code and email address to get started',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Colors.grey[600],
                textAlign: TextAlign.center,
              ),
            ),
            
            const SizedBox(height: 32),
            
            // Invitation Code Field
            TextFormField(
              controller: widget.invitationCodeController,
              decoration: InputDecoration(
                labelText: 'Invitation Code',
                hintText: 'Enter your invitation code',
                prefixIcon: const Icon(Icons.confirmation_number),
                suffixIcon: IconButton(
                  icon: const Icon(Icons.content_paste),
                  onPressed: _pasteFromClipboard,
                  tooltip: 'Paste from clipboard',
                ),
                border: const OutlineInputBorder(),
                errorMaxLines: 2,
              ),
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'Please enter your invitation code';
                }
                if (value.trim().length < 10) {
                  return 'Invalid invitation code format';
                }
                return null;
              },
              onChanged: (value) {
                setState(() {
                  _isValid = false;
                  _validationMessage = null;
                });
              },
            ),
            
            const SizedBox(height: 16),
            
            // Email Field
            TextFormField(
              controller: widget.emailController,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(
                labelText: 'Email Address',
                hintText: 'Enter your email address',
                prefixIcon: Icon(Icons.email),
                border: OutlineInputBorder(),
              ),
              validator: (value) {
                if (value == null || value.trim().isEmpty) {
                  return 'Please enter your email address';
                }
                if (!Validators.isValidEmail(value.trim())) {
                  return 'Please enter a valid email address';
                }
                return null;
              },
              onChanged: (value) {
                setState(() {
                  _isValid = false;
                  _validationMessage = null;
                });
              },
            ),
            
            const SizedBox(height: 24),
            
            // Validation Status
            if (_validationMessage != null) ...[
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: _isValid ? Colors.green[50] : Colors.red[50],
                  border: Border.all(
                    color: _isValid ? Colors.green : Colors.red,
                  ),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  children: [
                    Icon(
                      _isValid ? Icons.check_circle : Icons.error,
                      color: _isValid ? Colors.green : Colors.red,
                      size: 20,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        _validationMessage!,
                        style: TextStyle(
                          color: _isValid ? Colors.green[700] : Colors.red[700],
                          fontSize: 14,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
            ],
            
            // Validate Button
            ElevatedButton(
              onPressed: _isValidating || _isValid ? null : _validateInvitation,
              style: ElevatedButton.styleFrom(
                backgroundColor: _isValid ? Colors.green : null,
                padding: const EdgeInsets.symmetric(vertical: 16),
              ),
              child: _isValidating
                  ? const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                          ),
                        ),
                        SizedBox(width: 8),
                        Text('Validating...'),
                      ],
                    )
                  : Text(_isValid ? 'Validated ✓' : 'Validate Invitation'),
            ),
            
            const SizedBox(height: 16),
            
            // Help Text
            Text(
              'Don\'t have an invitation code? Contact your system administrator.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Colors.grey[600],
                textAlign: TextAlign.center,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// =====================================================
// VALIDATORS UTILITY
// =====================================================

class Validators {
  static bool isValidEmail(String email) {
    return RegExp(r'^[^@]+@[^@]+\.[^@]+$').hasMatch(email);
  }
  
  static bool isValidPassword(String password) {
    // At least 8 characters, contains uppercase, lowercase, and number
    return password.length >= 8 &&
           password.contains(RegExp(r'[A-Z]')) &&
           password.contains(RegExp(r'[a-z]')) &&
           password.contains(RegExp(r'[0-9]'));
  }
}
