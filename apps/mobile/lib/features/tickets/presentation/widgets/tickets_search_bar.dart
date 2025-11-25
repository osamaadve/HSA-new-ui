import 'package:flutter/material.dart';

/// Search bar widget for tickets
class TicketsSearchBar extends StatefulWidget {
  final Function(String) onSearchChanged;
  
  const TicketsSearchBar({
    super.key,
    required this.onSearchChanged,
  });

  @override
  State<TicketsSearchBar> createState() => _TicketsSearchBarState();
}

class _TicketsSearchBarState extends State<TicketsSearchBar> {
  final TextEditingController _controller = TextEditingController();
  
  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16),
      child: TextField(
        controller: _controller,
        decoration: InputDecoration(
          hintText: 'Search tickets...',
          prefixIcon: const Icon(Icons.search),
          suffixIcon: _controller.text.isNotEmpty
              ? IconButton(
                  onPressed: () {
                    _controller.clear();
                    widget.onSearchChanged('');
                  },
                  icon: const Icon(Icons.clear),
                )
              : null,
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          filled: true,
          fillColor: Theme.of(context).colorScheme.surface,
        ),
        onChanged: widget.onSearchChanged,
        textInputAction: TextInputAction.search,
      ),
    );
  }
}
