"""
Saraang App - AI Acoustic & Frequency Compatibility Engine

Implements logarithmic decibel summation and frequency collision detection.
Policy: warning-only (never hard-rejects bookings on acoustic estimates);
all threshold overruns and frequency clashes are surfaced as clear warnings.
"""

from typing import List, Dict, Any, Optional
import math
from pydantic import BaseModel, Field


class InstrumentAcousticProfile(BaseModel):
    id: int
    name: str
    category: Optional[str] = None
    base_decibels: int
    frequency_band: Optional[str] = "Mid"
    quantity: int = 1


class RoomAcousticProfile(BaseModel):
    id: int
    name: str
    max_decibel_threshold: int
    echo_factor: float = 1.0


class SessionTypeRules(BaseModel):
    id: int
    name: str
    participant_limit: int
    is_strict_lockdown: bool = False


class AcousticEvaluation(BaseModel):
    compatible: bool
    total_decibels: float
    effective_decibels: float
    max_allowed_decibels: float
    echo_factor: float
    is_strict_lockdown: bool
    frequency_band_distribution: Dict[str, int]
    frequency_collisions: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    rejection_reasons: List[str] = Field(default_factory=list)


def add_decibels(db1: float, db2: float) -> float:
    """
    Logarithmically adds two sound pressure levels:
    10 * log10( 10^(db1 / 10) + 10^(db2 / 10) )
    Asserts: 60dB + 60dB = 63.0dB
    """
    linear = (10.0 ** (db1 / 10.0)) + (10.0 ** (db2 / 10.0))
    return round(10.0 * math.log10(linear), 1)


def calculate_logarithmic_decibels(instruments: List[InstrumentAcousticProfile]) -> float:
    """
    Computes total acoustic sound pressure level using logarithmic summation:
    L_total = 10 * log10( sum( quantity_i * 10^(L_i / 10) ) )
    """
    if not instruments:
        return 35.0  # Baseline ambient room noise in dB

    linear_sum = 0.0
    for inst in instruments:
        qty = max(1, inst.quantity)
        linear_sum += qty * (10.0 ** (inst.base_decibels / 10.0))

    if linear_sum <= 0:
        return 35.0

    total_db = 10.0 * math.log10(linear_sum)
    return round(total_db, 1)


def evaluate_frequency_collisions(instruments: List[InstrumentAcousticProfile]) -> Dict[str, Any]:
    """
    Detects acoustic frequency band collisions.
    Overlapping high-energy instruments in the same band (especially Low or Low-Mid)
    cause muddiness, phase cancellation, and acoustic distortion.
    """
    band_distribution: Dict[str, int] = {}
    band_instruments: Dict[str, List[str]] = {}

    for inst in instruments:
        band = (inst.frequency_band or "Mid").strip()
        band_distribution[band] = band_distribution.get(band, 0) + inst.quantity
        if band not in band_instruments:
            band_instruments[band] = []
        band_instruments[band].append(f"{inst.name} ({inst.base_decibels}dB x{inst.quantity})")

    collisions: List[str] = []
    warnings: List[str] = []

    low_count = band_distribution.get("Low", 0) + band_distribution.get("Sub-Bass", 0)
    if low_count >= 2:
        names = ", ".join(band_instruments.get("Low", []) + band_instruments.get("Sub-Bass", []))
        collisions.append(
            f"Low-frequency clash detected ({low_count} low-end sources: {names}). "
            "High risk of bass boom and structural resonance."
        )

    mid_count = band_distribution.get("Mid", 0) + band_distribution.get("Low-Mid", 0)
    if mid_count >= 4:
        warnings.append(
            f"High mid-range congestion ({mid_count} instruments). Masking and intelligibility loss likely."
        )

    return {
        "band_distribution": band_distribution,
        "collisions": collisions,
        "warnings": warnings,
    }


def evaluate_acoustic_compatibility(
    room: RoomAcousticProfile,
    instruments: List[InstrumentAcousticProfile],
    session_type: SessionTypeRules,
) -> AcousticEvaluation:
    """
    Evaluates the acoustic load and frequency balance for a requested session.
    Warning-only policy: bookings are never hard-rejected for acoustic estimates;
    issues are returned in `warnings` and `frequency_collisions`.
    """
    warnings: List[str] = []

    raw_decibels = calculate_logarithmic_decibels(instruments)
    echo_factor = max(0.01, room.echo_factor)
    effective_decibels = round(raw_decibels + 10.0 * math.log10(echo_factor), 1)

    max_threshold = float(room.max_decibel_threshold)
    if session_type.is_strict_lockdown:
        if not ("live room" in room.name.lower() or "studio a" in room.name.lower()):
            max_threshold = max(50.0, max_threshold - 10.0)
            warnings.append(
                "Recording headroom notice: recommended max decibel level reduced by 10 dB in this room."
            )

    if effective_decibels > max_threshold:
        warnings.append(
            f"Volume warning: estimated sound level ({effective_decibels} dB) exceeds the "
            f"recommended threshold ({max_threshold} dB) for '{room.name}'. Keep monitor/amp levels controlled."
        )

    freq_result = evaluate_frequency_collisions(instruments)
    collisions = freq_result["collisions"]
    warnings.extend(freq_result["warnings"])

    if collisions:
        label = "Recording notice" if session_type.is_strict_lockdown else "Acoustic notice"
        warnings.append(f"{label}: {'; '.join(collisions)}")

    return AcousticEvaluation(
        compatible=True,
        total_decibels=raw_decibels,
        effective_decibels=effective_decibels,
        max_allowed_decibels=max_threshold,
        echo_factor=echo_factor,
        is_strict_lockdown=session_type.is_strict_lockdown,
        frequency_band_distribution=freq_result["band_distribution"],
        frequency_collisions=collisions,
        warnings=warnings,
        rejection_reasons=[],
    )
