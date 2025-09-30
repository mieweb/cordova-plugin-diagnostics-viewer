# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-09-30

### Added
- Initial release of Cordova Diagnostics Viewer Plugin
- In-app modal interface for viewing device logs
- Configurable send handlers for log sharing
- Log redaction capabilities for security
- CSS theming support with Bootstrap integration
- Responsive design for all screen sizes
- Pure JavaScript implementation (no native code required)
- Support for cordova-plugin-native-logs integration
- Comprehensive API with init, open, close, and setSendHandler methods
- Full documentation with usage examples

### Features
- **DiagnosticsViewer.init()** - Initialize with custom configuration
- **DiagnosticsViewer.open()** - Open the diagnostics modal
- **DiagnosticsViewer.close()** - Close the diagnostics modal
- **DiagnosticsViewer.setSendHandler()** - Configure log sending behavior
- **Configurable Options**:
  - Custom modal title
  - Line limit for log display
  - Redaction callbacks for sensitive data
  - Custom send handlers
  - Theme customization via CSS variables

### Supported Platforms
- iOS 5.0+
- Android 8.0+
- Requires Cordova 9.0+

### Dependencies
- cordova-plugin-native-logs (for device log access)
