Pod::Spec.new do |s|
  s.name           = 'EarshotNowPlaying'
  s.version        = '0.1.0'
  s.summary        = 'Earshot local native module: earshot-now-playing'
  s.description    = 'Earshot local native module: earshot-now-playing'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  # The module itself plus the pure-Swift core. Tests and Package.swift stay out of the app.
  s.source_files = '*.swift', 'Core/Sources/**/*.swift'
end
