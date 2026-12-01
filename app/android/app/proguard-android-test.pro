# Error Prone's compile-time annotation references a JDK compiler type.
-dontwarn javax.lang.model.element.Modifier

# The instrumentation runner discovers the test by its name on the command line.
-keep class com.guitar.fretboardhero.MicrophoneTest { *; }
