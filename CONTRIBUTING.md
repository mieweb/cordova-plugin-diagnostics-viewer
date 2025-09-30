# Contributing to Cordova Diagnostics Viewer Plugin

We welcome contributions to the Cordova Diagnostics Viewer Plugin! This document provides guidelines for contributing to the project.

## How to Contribute

### Reporting Issues

1. **Search existing issues** first to avoid duplicates
2. **Use the issue template** when creating new issues
3. **Provide detailed information** including:
   - Plugin version
   - Cordova version
   - Platform (iOS/Android) and version
   - Steps to reproduce
   - Expected vs actual behavior
   - Any error messages or logs

### Submitting Pull Requests

1. **Fork the repository** and create a feature branch
2. **Make your changes** following our coding standards
3. **Test your changes** thoroughly
4. **Update documentation** if needed
5. **Submit a pull request** with a clear description

### Development Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/cordova-plugin-diagnostics-viewer.git
cd cordova-plugin-diagnostics-viewer

# Create a feature branch
git checkout -b feature/your-feature-name

# Make your changes and commit
git add .
git commit -m "Add your feature description"

# Push and create PR
git push origin feature/your-feature-name
```

### Coding Standards

- **JavaScript**: Follow ES6+ standards
- **CSS**: Use CSS custom properties for theming
- **Documentation**: Update README.md for API changes
- **Comments**: Write clear, concise comments for complex logic

### Testing

Before submitting:
1. Test on both iOS and Android
2. Verify the plugin works with different Cordova versions
3. Test the API methods thoroughly
4. Ensure CSS theming works correctly
