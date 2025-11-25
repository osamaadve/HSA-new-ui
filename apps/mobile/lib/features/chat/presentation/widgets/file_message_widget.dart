import 'package:flutter/material.dart';

import '../../domain/entities/message.dart';

/// Widget for displaying file attachments in messages
class FileMessageWidget extends StatelessWidget {
  final MessageAttachment attachment;
  final bool isMe;

  const FileMessageWidget({
    super.key,
    required this.attachment,
    required this.isMe,
  });

  @override
  Widget build(BuildContext context) {
    if (attachment.mimeType.startsWith('image/')) {
      return _buildImageAttachment(context);
    } else if (attachment.mimeType.startsWith('video/')) {
      return _buildVideoAttachment(context);
    } else {
      return _buildFileAttachment(context);
    }
  }

  /// Build image attachment
  Widget _buildImageAttachment(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(
        maxWidth: 250,
        maxHeight: 200,
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image.network(
          attachment.url,
          fit: BoxFit.cover,
          loadingBuilder: (context, child, loadingProgress) {
            if (loadingProgress == null) return child;
            
            return Container(
              width: 250,
              height: 200,
              color: Colors.grey[200],
              child: const Center(
                child: CircularProgressIndicator(),
              ),
            );
          },
          errorBuilder: (context, error, stackTrace) {
            return Container(
              width: 250,
              height: 200,
              decoration: BoxDecoration(
                color: Colors.grey[200],
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.broken_image,
                    size: 48,
                    color: Colors.grey[400],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Failed to load image',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: Colors.grey[600],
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

  /// Build video attachment
  Widget _buildVideoAttachment(BuildContext context) {
    return Container(
      width: 250,
      height: 200,
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Thumbnail or placeholder
          if (attachment.thumbnailUrl != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: Image.network(
                attachment.thumbnailUrl!,
                width: 250,
                height: 200,
                fit: BoxFit.cover,
              ),
            )
          else
            Icon(
              Icons.videocam,
              size: 48,
              color: Colors.white,
            ),
          
          // Play button
          Container(
            decoration: BoxDecoration(
              color: Colors.black54,
              shape: BoxShape.circle,
            ),
            child: IconButton(
              onPressed: () {
                // TODO: Open video player
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Video player not implemented')),
                );
              },
              icon: const Icon(
                Icons.play_arrow,
                color: Colors.white,
                size: 32,
              ),
            ),
          ),
        ],
      ),
    );
  }

  /// Build file attachment
  Widget _buildFileAttachment(BuildContext context) {
    final fileExtension = attachment.name.split('.').last.toUpperCase();
    final fileSizeText = _formatFileSize(attachment.size);
    
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isMe 
            ? Colors.white.withOpacity(0.2)
            : Colors.grey[100],
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isMe 
              ? Colors.white.withOpacity(0.3)
              : Colors.grey[300]!,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          // File icon
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: _getFileTypeColor(fileExtension),
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(
              _getFileTypeIcon(fileExtension),
              color: Colors.white,
              size: 24,
            ),
          ),
          
          const SizedBox(width: 12),
          
          // File info
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  attachment.name,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: isMe ? Colors.white : null,
                    fontWeight: FontWeight.w600,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                const SizedBox(height: 2),
                Text(
                  '$fileExtension • $fileSizeText',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: isMe 
                        ? Colors.white.withOpacity(0.7)
                        : Colors.grey[600],
                  ),
                ),
              ],
            ),
          ),
          
          // Download button
          IconButton(
            onPressed: () {
              // TODO: Download file
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(content: Text('Download not implemented')),
              );
            },
            icon: Icon(
              Icons.download,
              color: isMe ? Colors.white : Colors.grey[600],
            ),
          ),
        ],
      ),
    );
  }

  /// Get file type icon
  IconData _getFileTypeIcon(String extension) {
    switch (extension.toLowerCase()) {
      case 'pdf':
        return Icons.picture_as_pdf;
      case 'doc':
      case 'docx':
        return Icons.description;
      case 'xls':
      case 'xlsx':
        return Icons.table_chart;
      case 'ppt':
      case 'pptx':
        return Icons.slideshow;
      case 'zip':
      case 'rar':
        return Icons.archive;
      case 'txt':
        return Icons.text_snippet;
      default:
        return Icons.attach_file;
    }
  }

  /// Get file type color
  Color _getFileTypeColor(String extension) {
    switch (extension.toLowerCase()) {
      case 'pdf':
        return Colors.red[600]!;
      case 'doc':
      case 'docx':
        return Colors.blue[600]!;
      case 'xls':
      case 'xlsx':
        return Colors.green[600]!;
      case 'ppt':
      case 'pptx':
        return Colors.orange[600]!;
      case 'zip':
      case 'rar':
        return Colors.purple[600]!;
      case 'txt':
        return Colors.grey[600]!;
      default:
        return Colors.grey[500]!;
    }
  }

  /// Format file size for display
  String _formatFileSize(int bytes) {
    if (bytes < 1024) {
      return '${bytes}B';
    } else if (bytes < 1024 * 1024) {
      return '${(bytes / 1024).toStringAsFixed(1)}KB';
    } else if (bytes < 1024 * 1024 * 1024) {
      return '${(bytes / (1024 * 1024)).toStringAsFixed(1)}MB';
    } else {
      return '${(bytes / (1024 * 1024 * 1024)).toStringAsFixed(1)}GB';
    }
  }
}
