'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Check, Palette } from 'lucide-react'
import { COLOR_TEMPLATE_PRESETS, type ColorTemplate } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'

interface ColorTemplateSelectorProps {
    currentColors: {
        primary: string
        secondary: string
        accent: string
        background: string
    }
    onApply: (template: ColorTemplate) => void
}

export function ColorTemplateSelector({ currentColors, onApply }: ColorTemplateSelectorProps) {
    const isCurrentTemplate = (template: ColorTemplate) => {
        return (
            currentColors.primary?.toLowerCase() === template.primary.toLowerCase() &&
            currentColors.secondary?.toLowerCase() === template.secondary.toLowerCase()
        )
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Palette className="h-5 w-5" />
                    قوالب الألوان الجاهزة
                </CardTitle>
                <CardDescription>
                    اختر من قوالب الألوان المصممة مسبقاً لتطبيقها مباشرة
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {COLOR_TEMPLATE_PRESETS.map((template) => {
                        const isActive = isCurrentTemplate(template)
                        return (
                            <button
                                key={template.id}
                                onClick={() => onApply(template)}
                                className={cn(
                                    "relative p-3 rounded-lg border-2 transition-all hover:scale-105",
                                    isActive
                                        ? "border-primary ring-2 ring-primary/20"
                                        : "border-border hover:border-primary/50"
                                )}
                            >
                                {isActive && (
                                    <div className="absolute -top-2 -right-2 bg-primary text-primary-foreground rounded-full p-1">
                                        <Check className="h-3 w-3" />
                                    </div>
                                )}
                                
                                {/* Color Preview */}
                                <div className="flex gap-1 mb-2 justify-center">
                                    <div
                                        className="w-6 h-6 rounded-full border"
                                        style={{ backgroundColor: template.primary }}
                                        title="اللون الأساسي"
                                    />
                                    <div
                                        className="w-6 h-6 rounded-full border"
                                        style={{ backgroundColor: template.secondary }}
                                        title="اللون الثانوي"
                                    />
                                    <div
                                        className="w-6 h-6 rounded-full border"
                                        style={{ backgroundColor: template.accent }}
                                        title="لون التأكيد"
                                    />
                                </div>
                                
                                {/* Template Name */}
                                <p className="text-xs font-medium text-center">{template.name}</p>
                                
                                {/* Gradient Preview */}
                                <div
                                    className="mt-2 h-2 rounded-full"
                                    style={{
                                        background: `linear-gradient(135deg, ${template.primary}, ${template.secondary})`
                                    }}
                                />
                            </button>
                        )
                    })}
                </div>
                
                {/* Current Colors Display */}
                <div className="mt-4 p-3 bg-muted/50 rounded-lg">
                    <p className="text-xs text-muted-foreground mb-2">الألوان الحالية:</p>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <div
                                className="w-5 h-5 rounded border"
                                style={{ backgroundColor: currentColors.primary }}
                            />
                            <span className="text-xs font-mono">{currentColors.primary}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div
                                className="w-5 h-5 rounded border"
                                style={{ backgroundColor: currentColors.secondary }}
                            />
                            <span className="text-xs font-mono">{currentColors.secondary}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div
                                className="w-5 h-5 rounded border"
                                style={{ backgroundColor: currentColors.accent }}
                            />
                            <span className="text-xs font-mono">{currentColors.accent}</span>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
