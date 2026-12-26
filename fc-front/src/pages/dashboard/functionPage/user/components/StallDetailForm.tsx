import { useState } from 'react'
import { useSession } from '@/api/adminApi'
import { createAppointment, notificationsQueryKey } from '@/api/notificationApi'
import type { StallFormProps } from '@/api/stallApi'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarIcon, Loader2Icon } from 'lucide-react'

import {
  addDays,
  formatISODate,
  formatLongDate,
  parseISODate,
} from '@/lib/format'
import { cn } from '@/lib/utils'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { toast } from '@/components/ui/toast'

export default function StallDetailForm({
  stall,
  setOpenDialog,
  onSubmit,
}: StallFormProps) {
  const queryClient = useQueryClient()
  const price = stall.stallTierNumber?.tierPrice * stall.stallSize || 0
  const [pending, setPending] = useState(false)
  const [appointmentDate, setAppointmentDate] = useState<Date>()

  const mutation = useMutation({
    mutationFn: createAppointment,
    onError: (error: Error) => {
      console.error('Error updating stall:', error)
      toast.error(`${error}`)
    },
    onSuccess: async (data) => {
      toast.success('Appointment request sent successfully')
      await queryClient.invalidateQueries({
        queryKey: notificationsQueryKey.all,
      })
      if (onSubmit) onSubmit(data)
      if (setOpenDialog) setOpenDialog(false)
    },
  })

  const { data, error, isLoading } = useSession()

  if (isLoading) {
    return <div className="justify-center p-4">Loading...</div>
  }

  if (error || !data) {
    return <div className="justify-center p-4">{error?.message}</div>
  }

  async function handleAppointment() {
    setPending(true)

    if (!data?.user?.id) {
      throw new Error('User ID is required')
    }
    if (!appointmentDate) {
      throw new Error('Please select an appointment date')
    }

    const values = {
      userId: data.user.id,
      notificationMessage: `I want to make appointment for Stall ${stall.stallNumber}`,
      appointmentDate: appointmentDate,
      stallNumber: stall.stallNumber,
    }

    await mutation.mutateAsync(values)

    setPending(false)
  }

  return (
    <Card className="w-full border-none shadow-none">
      <CardHeader className="relative rounded-md">
        {stall.stallImage ? (
          <img
            src={stall.stallImage}
            alt={`Stall ${stall.stallNumber}`}
            className="h-56 w-full rounded-lg object-cover"
            loading="lazy"
          />
        ) : (
          <div className="bg-muted text-muted-foreground flex h-56 w-full items-center justify-center rounded-lg text-sm">
            No photo available
          </div>
        )}
        <Badge className="bg-opacity-70 absolute top-3 left-3 bg-black px-2 py-1 text-sm font-semibold text-white">
          Stall #{stall.stallNumber}
        </Badge>
      </CardHeader>
      <CardContent className="pt-6 pb-0">
        <CardTitle className="mb-2 text-2xl">{stall.stallName}</CardTitle>
        <CardDescription className="mb-6">
          {stall.description || 'No description available'}
        </CardDescription>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm font-medium">
              Size:
            </span>
            <span className="text-sm font-semibold">{stall.stallSize} m²</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm font-medium">
              Status:
            </span>
            <Badge variant={stall.rentStatus ? 'destructive' : 'secondary'}>
              {stall.rentStatus ? 'Occupied' : 'Available'}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm font-medium">
              Tenant:
            </span>
            <span className="text-sm font-semibold">
              {stall.rentStatus
                ? (stall.stallOwnerId?.name ?? 'Leased')
                : 'None'}
            </span>
          </div>
        </div>
        {stall.rentStatus ? (
          ''
        ) : (
          <div className="flex w-full flex-col items-center justify-between gap-4">
            <div className="flex w-full items-center justify-between">
              <span className="text-sm font-medium">Price:</span>
              <span className="text-2xl font-bold">RM {price.toFixed(2)}</span>
            </div>
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    className={cn(
                      'w-full justify-start text-left font-normal',
                      !appointmentDate && 'text-muted-foreground',
                    )}
                  />
                }
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {appointmentDate ? (
                  formatLongDate(appointmentDate)
                ) : (
                  <span>Pick a date</span>
                )}
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="flex w-auto flex-col space-y-2 p-2"
              >
                <Select
                  placeholder="Select"
                  onValueChange={(value) =>
                    value &&
                    setAppointmentDate(addDays(new Date(), parseInt(value)))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Today</SelectItem>
                    <SelectItem value="1">Tomorrow</SelectItem>
                    <SelectItem value="3">In 3 days</SelectItem>
                    <SelectItem value="7">In a week</SelectItem>
                  </SelectContent>
                </Select>
                <div className="rounded-md border">
                  <Calendar
                    mode="single"
                    value={
                      appointmentDate ? formatISODate(appointmentDate) : null
                    }
                    onValueChange={(next) =>
                      setAppointmentDate(
                        typeof next === 'string'
                          ? parseISODate(next)
                          : undefined,
                      )
                    }
                    min={formatISODate(addDays(new Date(), 1))}
                  />
                </div>
              </PopoverContent>
            </Popover>
            <Button
              className="w-full"
              disabled={mutation.isPending || !appointmentDate}
              onClick={handleAppointment}
            >
              {pending ? (
                <>
                  Make Appointment
                  <Loader2Icon className="ml-2 h-4 w-4 animate-spin" />
                </>
              ) : (
                'Make Appointment'
              )}
            </Button>
          </div>
        )}
      </CardContent>
      <CardFooter className="sr-only"></CardFooter>
    </Card>
  )
}
