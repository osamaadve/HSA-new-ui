// =====================================================
// HSA FLUTTER VALIDATORS UTILITY
// =====================================================
// Common validation functions for forms and inputs
// =====================================================

class Validators {
  /// Validate email format
  static bool isValidEmail(String email) {
    return RegExp(r'^[^@]+@[^@]+\.[^@]+$').hasMatch(email);
  }
  
  /// Validate password strength
  /// Requires: 8+ chars, uppercase, lowercase, number
  static bool isValidPassword(String password) {
    if (password.length < 8) return false;
    if (!password.contains(RegExp(r'[A-Z]'))) return false;
    if (!password.contains(RegExp(r'[a-z]'))) return false;
    if (!password.contains(RegExp(r'[0-9]'))) return false;
    return true;
  }
  
  /// Get password strength score (0-4)
  static int getPasswordStrength(String password) {
    int score = 0;
    
    if (password.length >= 8) score++;
    if (password.contains(RegExp(r'[A-Z]'))) score++;
    if (password.contains(RegExp(r'[a-z]'))) score++;
    if (password.contains(RegExp(r'[0-9]'))) score++;
    if (password.contains(RegExp(r'[!@#$%^&*(),.?":{}|<>]'))) score++;
    
    return score > 4 ? 4 : score;
  }
  
  /// Validate name (2+ characters, letters only)
  static bool isValidName(String name) {
    return name.trim().length >= 2 && 
           RegExp(r'^[a-zA-Z\s]+$').hasMatch(name.trim());
  }
  
  /// Validate invitation code format
  static bool isValidInvitationCode(String code) {
    return code.startsWith('INV_') && code.length >= 10;
  }
}
